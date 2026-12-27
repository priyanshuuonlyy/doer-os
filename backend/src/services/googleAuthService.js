import jwt from 'jsonwebtoken';
import { OAuth2Client } from 'google-auth-library';

import { env } from '../config/env.js';

const SESSION_ISSUER = 'doer-api';
const SESSION_AUDIENCE = 'doer-web';

const googleClient = new OAuth2Client();

function normalizeSameSite(value) {
  const normalized = `${value}`.toLowerCase();

  if (normalized === 'strict') {
    return 'strict';
  }

  if (normalized === 'none') {
    return 'none';
  }

  return 'lax';
}

function getCookieOptions() {
  return {
    domain: env.authCookieDomain || undefined,
    httpOnly: true,
    maxAge: 1000 * 60 * 60 * 24 * 7,
    sameSite: normalizeSameSite(env.authCookieSameSite),
    secure: env.authCookieSecure,
  };
}

function getGoogleAudiences() {
  if (env.googleClientIds.length) {
    return env.googleClientIds;
  }

  if (env.googleClientId) {
    return [env.googleClientId];
  }

  return [];
}

export function buildPublicUserFromClaims(claims) {
  if (!claims?.sub || !claims?.email) {
    return null;
  }

  return {
    authProvider: claims.authProvider ?? 'google',
    email: claims.email,
    emailVerified: Boolean(claims.emailVerified),
    id: claims.sub,
    name: claims.name ?? claims.email,
    picture: claims.picture ?? '',
  };
}

export async function verifyGoogleCredential(credential) {
  if (!credential) {
    throw new Error('Google credential is required.');
  }

  const audience = getGoogleAudiences();

  if (!audience.length) {
    throw new Error('Google OAuth is not configured on the server.');
  }

  const ticket = await googleClient.verifyIdToken({
    audience,
    idToken: credential,
  });
  const payload = ticket.getPayload();

  if (!payload?.sub || !payload.email) {
    throw new Error('Google did not return a usable account profile.');
  }

  if (!payload.email_verified) {
    throw new Error('Google account email must be verified before sign-in.');
  }

  return {
    authProvider: 'google',
    email: payload.email,
    emailVerified: Boolean(payload.email_verified),
    hostedDomain: payload.hd ?? '',
    id: payload.sub,
    name: payload.name ?? payload.email,
    picture: payload.picture ?? '',
  };
}

export function createSessionToken(user) {
  return jwt.sign(
    {
      authProvider: user.authProvider ?? 'google',
      email: user.email,
      emailVerified: Boolean(user.emailVerified),
      name: user.name,
      picture: user.picture,
      sub: user.id,
    },
    env.jwtSecret,
    {
      audience: SESSION_AUDIENCE,
      expiresIn: '7d',
      issuer: SESSION_ISSUER,
    },
  );
}

export function verifySessionToken(token) {
  try {
    return jwt.verify(token, env.jwtSecret, {
      audience: SESSION_AUDIENCE,
      issuer: SESSION_ISSUER,
    });
  } catch (error) {
    return null;
  }
}

export function setAuthCookie(res, token) {
  res.cookie(env.authCookieName, token, getCookieOptions());
}

export function clearAuthCookie(res) {
  res.clearCookie(env.authCookieName, getCookieOptions());
}

const SESSION_COOKIE_NAME = 'doer.sid';
const serviceSessionStore = new Map();

function createSessionRecord(serviceId, overrides = {}) {
  return {
    connected: true,
    lastAuthenticatedAt: new Date().toISOString(),
    provider: serviceId,
    secureVault: 'httpOnly cookie + server-side mapping',
    ...overrides,
  };
}

function buildScopedServiceKey(userId, serviceId) {
  return `${userId ?? 'anonymous-session'}:${serviceId}`;
}

export function ensureDashboardSession(req, res) {
  const existingSessionId = req.cookies?.[SESSION_COOKIE_NAME];
  const sessionId =
    existingSessionId ??
    `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 9)}`;

  if (!existingSessionId) {
    res.cookie(SESSION_COOKIE_NAME, sessionId, {
      httpOnly: true,
      sameSite: 'lax',
      secure: process.env.NODE_ENV === 'production',
      maxAge: 1000 * 60 * 60 * 24 * 14,
    });
  }

  return sessionId;
}

export function getServiceSessions(services, userId) {
  return services.map((service) => ({
    ...service,
    session:
      serviceSessionStore.get(buildScopedServiceKey(userId, service.id)) ??
      createSessionRecord(service.id),
  }));
}

export function connectServiceSession(serviceId, userId) {
  const session = createSessionRecord(serviceId);
  serviceSessionStore.set(buildScopedServiceKey(userId, serviceId), session);
  return session;
}

export function disconnectServiceSession(serviceId, userId) {
  const session = createSessionRecord(serviceId, { connected: false });
  serviceSessionStore.set(buildScopedServiceKey(userId, serviceId), session);
  return session;
}

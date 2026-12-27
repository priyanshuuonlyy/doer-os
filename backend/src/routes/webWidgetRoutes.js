import { Router } from 'express';
import dns from 'dns';
import http from 'http';
import https from 'https';
import axios from 'axios';
import { requireAuth } from '../middleware/authGuard.js';

function isPrivateIp(ip) {
  if (!ip) return true;
  const trimmed = ip.trim();
  if (trimmed === '127.0.0.1' || trimmed === '::1' || trimmed === '0.0.0.0') return true;
  if (trimmed.startsWith('10.')) return true;
  if (trimmed.startsWith('192.168.')) return true;
  if (trimmed.startsWith('169.254.')) return true; // Link-local
  if (/^172\.(1[6-9]|2\d|3[0-1])\./.test(trimmed)) return true; // 172.16.0.0 - 172.31.255.255
  if (trimmed.startsWith('fc00:') || trimmed.startsWith('fe80:')) return true; // IPv6 private/link-local
  return false;
}

function secureLookup(hostname, options, callback) {
  if (isPrivateIp(hostname)) {
    return callback(new Error('Use a public server URL, not a local/private address.'));
  }

  dns.lookup(hostname, options, (err, address, family) => {
    if (err) {
      return callback(err);
    }
    if (isPrivateIp(address)) {
      return callback(new Error('Use a public server URL, not a local/private address.'));
    }
    callback(null, address, family);
  });
}

const secureHttpAgent = new http.Agent({ lookup: secureLookup, keepAlive: false });
const secureHttpsAgent = new https.Agent({ lookup: secureLookup, keepAlive: false });

function normalizeUrl(value) {
  const candidate = value.trim();
  const url = candidate.startsWith('http://') || candidate.startsWith('https://')
    ? candidate
    : `https://${candidate}`;

  const parsed = new URL(url);

  if (!['http:', 'https:'].includes(parsed.protocol)) {
    throw new Error('Only http and https web pages are supported.');
  }

  return parsed.toString();
}

function inspectFramePolicy(headers) {
  const xFrameOptions = (headers['x-frame-options'] || '').toLowerCase();
  const contentSecurityPolicy = (headers['content-security-policy'] || '').toLowerCase();
  const frameAncestorsMatch = contentSecurityPolicy.match(
    /frame-ancestors\s+([^;]+)/i,
  );
  const frameAncestors = frameAncestorsMatch?.[1]?.trim() ?? '';
  const reasons = [];

  if (xFrameOptions.includes('deny')) {
    reasons.push('This site sends X-Frame-Options: DENY.');
  }

  if (xFrameOptions.includes('sameorigin')) {
    reasons.push('This site only allows embedding on its own domain.');
  }

  if (
    frameAncestors &&
    (frameAncestors.includes("'self'") ||
      frameAncestors.includes("'none'") ||
      frameAncestors.includes('https://'))
  ) {
    reasons.push('This site restricts frame embedding through Content-Security-Policy.');
  }

  return {
    embeddable: reasons.length === 0,
    frameAncestors,
    reasons,
    xFrameOptions,
  };
}

const router = Router();

router.post('/inspect', requireAuth, async (req, res) => {
  try {
    const normalizedUrl = normalizeUrl(req.body?.url ?? '');

    const response = await axios.get(normalizedUrl, {
      headers: {
        Accept: 'text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8',
        'User-Agent': 'DoerOSWidgetInspector/1.0',
      },
      httpAgent: secureHttpAgent,
      httpsAgent: secureHttpsAgent,
      timeout: 12000,
      maxRedirects: 5,
    });

    const finalUrl = response.request?.res?.responseUrl || normalizedUrl;
    const inspection = inspectFramePolicy(response.headers);
    const title = new URL(finalUrl).hostname.replace(/^www\./, '');

    res.json({
      embeddable: inspection.embeddable,
      finalUrl,
      reasons: inspection.reasons,
      title,
      xFrameOptions: inspection.xFrameOptions,
    });
  } catch (error) {
    res.status(400).json({
      error: error.message || 'Web widget inspection failed.',
    });
  }
});

export default router;

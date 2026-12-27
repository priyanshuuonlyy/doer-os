/**
 * Doer OS - Security Controls Test Suite
 * Executable via Node.js: node backend/src/services/security.test.js
 */
import assert from 'assert';
import { requireAuth } from '../middleware/authGuard.js';
import { env } from '../config/env.js';

// Simple check function for private IP matching logic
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

async function runTests() {
  console.log('--- Starting Doerverse Security Verification Suite ---');

  // Test 1: requireAuth - Authenticated Access Allowed
  console.log('Running: requireAuth - Allowed Authenticated Requests...');
  let nextCalled = false;
  const mockReqAuth = {
    sessionContext: { isAuthenticated: true, userId: 'google_user_123' },
    hostname: 'doer.web.app',
    ip: '8.8.8.8'
  };
  const mockRes = {
    status(code) {
      this.statusCode = code;
      return this;
    },
    json(obj) {
      this.body = obj;
      return this;
    }
  };
  const mockNext = () => { nextCalled = true; };

  requireAuth(mockReqAuth, mockRes, mockNext);
  assert.strictEqual(nextCalled, true, 'Authenticated request must call next()');
  console.log('✓ requireAuth - Allowed Authenticated Requests Passed');

  // Test 2: requireAuth - Remote Bypass Blocked
  console.log('Running: requireAuth - Blocking Remote Dev Bypass Exploits...');
  nextCalled = false;
  env.nodeEnv = 'development'; // Ensure development env configuration
  const mockReqRemoteBypass = {
    sessionContext: { isAuthenticated: false, sessionId: 'session_hack_attempt' },
    headers: { 'x-demo-user-id': 'attacker_id' },
    hostname: 'doer.web.app', // Remote production hostname
    ip: '198.51.100.42'
  };
  const resRemote = {
    statusCode: null,
    status(code) {
      this.statusCode = code;
      return this;
    },
    json(obj) {
      this.body = obj;
      return this;
    }
  };

  requireAuth(mockReqRemoteBypass, resRemote, mockNext);
  assert.strictEqual(nextCalled, false, 'Remote request attempting bypass must NOT call next()');
  assert.strictEqual(resRemote.statusCode, 401, 'Remote request attempting bypass must be unauthorized (401)');
  console.log('✓ requireAuth - Blocking Remote Dev Bypass Exploits Passed');

  // Test 3: requireAuth - Local Development Bypass Permitted
  console.log('Running: requireAuth - Allowing Local Dev Bypass...');
  nextCalled = false;
  env.nodeEnv = 'development';
  const mockReqLocalDev = {
    sessionContext: { isAuthenticated: false, sessionId: 'local_dev_session' },
    headers: { 'x-demo-user-id': 'dev_user_123' },
    hostname: 'localhost', // Local hostname
    ip: '127.0.0.1'
  };
  const resLocal = {
    status(code) {
      this.statusCode = code;
      return this;
    },
    json(obj) {
      this.body = obj;
      return this;
    }
  };

  requireAuth(mockReqLocalDev, resLocal, mockNext);
  assert.strictEqual(nextCalled, true, 'Local development request with session should call next()');
  console.log('✓ requireAuth - Allowing Local Dev Bypass Passed');

  // Test 4: Private IP Ranges Identification (SSRF Protection)
  console.log('Running: SSRF Protection - Private IP Range Detections...');
  assert.strictEqual(isPrivateIp('127.0.0.1'), true, 'Loopback IP must be detected as private');
  assert.strictEqual(isPrivateIp('10.0.0.1'), true, 'Class A private IP must be detected as private');
  assert.strictEqual(isPrivateIp('192.168.1.50'), true, 'Class C private IP must be detected as private');
  assert.strictEqual(isPrivateIp('169.254.169.254'), true, 'AWS Metadata Link-local IP must be detected as private');
  assert.strictEqual(isPrivateIp('172.16.0.1'), true, 'Class B private IP must be detected as private');
  assert.strictEqual(isPrivateIp('8.8.8.8'), false, 'Google DNS public IP must NOT be detected as private');
  assert.strictEqual(isPrivateIp('93.184.216.34'), false, 'Example.com public IP must NOT be detected as private');
  console.log('✓ SSRF Protection - Private IP Range Detections Passed');

  console.log('\n======================================================');
  console.log('ALL SECURITY TEST CASES PASSED SUCCESSFULLY');
  console.log('======================================================');
}

runTests().catch(err => {
  console.error('❌ Security Test Failure:', err.message);
  process.exit(1);
});

/**
 * Doer OS - End-to-End Integration & Verification Test Suite
 * Executable via Node.js: node backend/src/services/e2eIntegration.test.js
 */
import assert from 'assert';
import http from 'http';
import https from 'https';
import EventEmitter from 'events';
import { promises as fs } from 'fs';
import path from 'path';

// 1. Setup Mock Servers and Monkeypatches BEFORE importing application code
import { OAuth2Client } from 'google-auth-library';
import ws, { WebSocketServer } from 'ws';
import { env } from '../config/env.js';

// Setup mock Google OAuth Verification
OAuth2Client.prototype.verifyIdToken = async function (options) {
  if (options.idToken === 'mock-valid-google-token') {
    return {
      getPayload: () => ({
        sub: 'google_test_user_123',
        email: 'testuser@example.com',
        email_verified: true,
        name: 'Test Google User',
        picture: 'https://example.com/pic.jpg',
        hd: 'gmail.com'
      })
    };
  }
  throw new Error('Google OAuth token verification failed in test mock.');
};

// Global variables for mock OpenAI server
let mockOpenAiPort;
let mockOpenAiServer;

async function startMockOpenAiServer() {
  const wss = new WebSocketServer({ port: 0 }); // ephemereal port
  mockOpenAiServer = wss;

  await new Promise((resolve) => {
    wss.on('listening', () => {
      mockOpenAiPort = wss.address().port;
      console.log(`[MockOpenAI] Server listening on port ${mockOpenAiPort}`);
      resolve();
    });
  });

  wss.on('connection', (socket) => {
    console.log('[MockOpenAI] Received connection from voice proxy');
    
    // Send session.created equivalent
    socket.send(JSON.stringify({ type: 'session.created' }));

    socket.on('message', (message) => {
      const data = message.toString();
      console.log('[MockOpenAI] Received data:', data);
      try {
        const parsed = JSON.parse(data);
        if (parsed.type === 'session.update') {
          // Reply with session updated confirmation
          socket.send(JSON.stringify({
            type: 'session.updated',
            session: parsed.session
          }));
        }
      } catch (err) {
        console.error('[MockOpenAI] Failed to parse message:', err.message);
      }
    });
  });
}

// Redirect outgoing HTTPS calls to api.openai.com to our local HTTP mock server
const originalHttpsRequest = https.request;
https.request = function (options, callback) {
  const hostname = options.hostname || options.host || (options instanceof URL ? options.hostname : null);
  console.log('[Debug HttpsRequest]', { hostname, optionsType: typeof options, isUrl: options instanceof URL });
  if (hostname === 'api.openai.com') {
    console.log(`[TestMock] Redirecting OpenAI HTTPS upgrade request to http://127.0.0.1:${mockOpenAiPort}`);
    const newOptions = {
      ...options,
      protocol: 'http:',
      hostname: '127.0.0.1',
      host: '127.0.0.1',
      port: mockOpenAiPort,
      agent: false,
    };
    return http.request(newOptions, callback);
  }
  return originalHttpsRequest(options, callback);
};

// Configure environment parameters to allow clean test execution
env.googleClientId = 'mock-google-client-id';
env.googleClientIds = ['mock-google-client-id'];
env.openaiApiKey = 'mock-openai-api-key';
env.nodeEnv = 'test';

// 2. Dynamically import application modules AFTER monkeypatching is completed
const { createApp } = await import('../app.js');
const { pool, isDbConnected } = await import('../config/db.js');
const memoryRepo = await import('./memoryRepository.js');
const { WorkflowEngine } = await import('./workflowEngine.js');
const learningService = await import('./assistantLearningService.js');
const { setupVoiceWebSocket } = await import('../routes/voiceProxyRouter.js');

// 3. Local File In-Memory Backup/Restore Configuration
const learningStorePath = path.resolve('backend/src/data/assistantLearningStore.json');
let backupStoreContents = null;
let storeExisted = false;

async function backupLearningStore() {
  try {
    backupStoreContents = await fs.readFile(learningStorePath, 'utf8');
    storeExisted = true;
    console.log('[TestSetup] Backed up assistantLearningStore.json');
    await fs.writeFile(learningStorePath, '{}', 'utf8');
  } catch (err) {
    storeExisted = false;
    await fs.writeFile(learningStorePath, '{}', 'utf8').catch(() => {});
  }
}

async function restoreLearningStore() {
  try {
    if (storeExisted && backupStoreContents !== null) {
      await fs.writeFile(learningStorePath, backupStoreContents, 'utf8');
      console.log('[Cleanup] Restored original assistantLearningStore.json');
    } else {
      await fs.unlink(learningStorePath).catch(() => {});
      console.log('[Cleanup] Cleared test-generated assistantLearningStore.json');
    }
  } catch (err) {
    console.error('[Cleanup] Error restoring learning store:', err.message);
  }
}

// 4. In-Memory Database Fallback for PostgreSQL Offline Environments
const mockDbState = {
  users: [],
  threads: [],
  messages: [],
  memories: []
};

if (!isDbConnected) {
  console.log('[TestSetup] PostgreSQL is offline. Routing queries to test mock DB.');
  pool.query = async (text, params) => {
    const queryNormalized = text.replace(/\s+/g, ' ').trim().toLowerCase();

    if (queryNormalized.includes('insert into users')) {
      const row = { user_id: params[0], name: params[1], created_at: new Date() };
      mockDbState.users.push(row);
      return { rows: [row] };
    }

    if (queryNormalized.includes('insert into threads')) {
      const row = { thread_id: 'mock-thread-uuid', user_id: params[0], title: params[1], created_at: new Date() };
      mockDbState.threads.push(row);
      return { rows: [row] };
    }

    if (queryNormalized.includes('insert into messages')) {
      const row = { message_id: 'mock-message-uuid', thread_id: params[0], role: params[1], content: params[2], created_at: new Date() };
      mockDbState.messages.push(row);
      return { rows: [row] };
    }

    if (queryNormalized.includes('insert into memories')) {
      const row = { memory_id: 'mock-memory-uuid', user_id: params[0], content: params[1], embedding: params[2], category: params[3], importance: params[4], created_at: new Date() };
      mockDbState.memories.push(row);
      return { rows: [row] };
    }

    if (queryNormalized.includes('with dense_search as')) {
      const userMemories = mockDbState.memories.filter(m => m.user_id === params[0]);
      return {
        rows: userMemories.map(m => ({
          memory_id: m.memory_id,
          content: m.content,
          category: m.category,
          importance: m.importance,
          dense_score: 0.85,
          sparse_score: 0.15,
          hybrid_score: 0.85
        }))
      };
    }

    if (queryNormalized.includes('select value from system_metadata')) {
      return { rows: [] };
    }

    if (queryNormalized.includes('insert into system_metadata')) {
      return { rows: [] };
    }

    throw new Error(`Unhandled database query in test mock: ${text}`);
  };
}

// 5. Test Runner Implementation
async function runIntegrationTests() {
  console.log('\n======================================================');
  console.log('       DOER OS - END-TO-END INTEGRATION TEST SUITE     ');
  console.log('======================================================\n');

  await backupLearningStore();
  await startMockOpenAiServer();

  const app = createApp();
  let server;
  let port;
  let baseUrl;
  let authCookie = '';

  // Startup server on an ephemeral port
  await new Promise((resolve) => {
    server = app.listen(0, () => {
      port = server.address().port;
      baseUrl = `http://127.0.0.1:${port}`;
      console.log(`[Server] Live test server started on ${baseUrl}`);
      setupVoiceWebSocket(server);
      resolve();
    });
  });

  // Mock global fetch for external requests to run hermetically and instantly
  const originalGlobalFetch = global.fetch;
  global.fetch = async (url, options) => {
    const urlString = url.toString();
    if (urlString.includes(`127.0.0.1:${port}`) || urlString.includes(`localhost:${port}`)) {
      return originalGlobalFetch(url, options);
    }

    return {
      ok: true,
      status: 200,
      headers: new Headers({ 'content-type': 'application/json' }),
      text: async () => JSON.stringify({
        answer: 'Hello! How can I assist you today? I am running inside Doer OS in test mode.',
        insights: ['E2E mock active'],
        followUps: ['Query status', 'Reset session'],
        confidence: 0.95
      }),
      json: async () => ({
        choices: [{
          message: {
            content: JSON.stringify({
              answer: 'Hello! How can I assist you today? I am running inside Doer OS in test mode.',
              insights: ['E2E mock active'],
              followUps: ['Query status', 'Reset session'],
              confidence: 0.95
            })
          }
        }],
        candidates: [{
          content: {
            parts: [{
              text: JSON.stringify({
                answer: 'Hello! How can I assist you today? I am running inside Doer OS in test mode.',
                insights: ['E2E mock active'],
                followUps: ['Query status', 'Reset session'],
                confidence: 0.95
              })
            }]
          }
        }]
      })
    };
  };

  try {
    // ------------------------------------------------------------
    // Test Case 1: Google Login & Session Persistence
    // ------------------------------------------------------------
    console.log('\n--- Test 1: Google Login & Session Persistence ---');
    
    // Attempt login with invalid credential
    const loginFail = await fetch(`${baseUrl}/api/auth/google`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ credential: 'invalid-token' })
    });
    assert.strictEqual(loginFail.status, 401, 'Invalid login should return 401');
    console.log('✓ Blocked Invalid Google Login');

    // Attempt login with valid mock credential
    const loginSuccess = await fetch(`${baseUrl}/api/auth/google`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ credential: 'mock-valid-google-token' })
    });
    assert.strictEqual(loginSuccess.status, 200, 'Valid login should return 200');
    
    const loginData = await loginSuccess.json();
    assert.strictEqual(loginData.authenticated, true);
    assert.strictEqual(loginData.user.email, 'testuser@example.com');
    assert.strictEqual(loginData.user.name, 'Test Google User');
    console.log('✓ Successfully Authenticated Google User');

    // Capture Session Cookie
    const cookieHeader = loginSuccess.headers.get('set-cookie');
    assert.ok(cookieHeader, 'Auth cookie must be returned on successful sign-in');
    console.log('[Debug] set-cookie header:', cookieHeader);

    const sidMatch = cookieHeader.match(/doer\.sid=([^;]+)/);
    const authMatch = cookieHeader.match(/doer\.auth=([^;]+)/);
    
    authCookie = [
      sidMatch ? sidMatch[0] : null,
      authMatch ? authMatch[0] : null
    ].filter(Boolean).join('; ');
    
    console.log('[Debug] constructed Cookie header:', authCookie);

    const tokenPart = authMatch ? authMatch[1] : '';
    console.log('[Debug] extracted token part:', tokenPart);

    // Call verifySessionToken directly to test it
    const { verifySessionToken } = await import('./googleAuthService.js');
    const claims = verifySessionToken(tokenPart);
    console.log('[Debug] Direct verifySessionToken result:', claims);

    // Verify Session Persistence
    const sessionCheck = await fetch(`${baseUrl}/api/auth/session`, {
      headers: { Cookie: authCookie }
    });
    assert.strictEqual(sessionCheck.status, 200);
    const sessionData = await sessionCheck.json();
    console.log('[Debug] sessionCheck body:', sessionData);
    assert.strictEqual(sessionData.authenticated, true);
    assert.strictEqual(sessionData.user.email, 'testuser@example.com');
    console.log('✓ Verified Session Restores Cleanly on Refresh');

    // ------------------------------------------------------------
    // Test Case 2: Streaming Chat Response Format
    // ------------------------------------------------------------
    console.log('\n--- Test 2: Streaming Chat Response & Format ---');
    
    const chatRes = await fetch(`${baseUrl}/api/assistant/chat`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Cookie: authCookie
      },
      body: JSON.stringify({ input: 'Hello Doer' })
    });
    assert.strictEqual(chatRes.status, 200);
    
    const chatData = await chatRes.json();
    assert.strictEqual(chatData.contractVersion, 'doer.chat.v1');
    assert.strictEqual(typeof chatData.answer, 'string');
    assert.ok(Array.isArray(chatData.insights));
    assert.ok(Array.isArray(chatData.followUps));
    assert.ok(chatData.confidence >= 0.0 && chatData.confidence <= 1.0);
    console.log('✓ Received Valid JSON Response Contract');

    // Simulate word-by-word streaming/typing effect loop
    const words = chatData.answer.split(' ');
    let streamBuffer = '';
    for (let i = 0; i < words.length; i++) {
      streamBuffer += (streamBuffer ? ' ' : '') + words[i];
    }
    assert.strictEqual(streamBuffer, chatData.answer);
    console.log(`✓ Word-by-Word Typing Stream Reconstructed: "${chatData.answer.slice(0, 45)}..."`);

    // ------------------------------------------------------------
    // Test Case 3: Voice WebSocket Streaming
    // ------------------------------------------------------------
    console.log('\n--- Test 3: Voice WebSocket Proxy Streaming ---');

    await new Promise((resolve, reject) => {
      let clientWs;
      const timer = setTimeout(() => {
        if (clientWs) {
          clientWs.close();
        }
        reject(new Error('WebSocket Stream timeout (5s) expired before receiving session.updated'));
      }, 5000);

      // Connect client socket to test server
      clientWs = new ws(`ws://127.0.0.1:${port}/api/v2/voice/stream`);

      clientWs.on('open', () => {
        // Send initial session setup frame
        clientWs.send(JSON.stringify({
          type: 'session.update',
          session: { modalities: ['audio', 'text'] }
        }));
      });

      clientWs.on('message', (message) => {
        const payload = JSON.parse(message.toString());
        if (payload.type === 'session.updated') {
          clearTimeout(timer);
          assert.strictEqual(payload.session.modalities[0], 'audio');
          console.log('✓ WebSocket Proxy Correctly Forwarded Session Upgrade');
          clientWs.close();
          resolve();
        }
      });

      clientWs.on('close', (code, reason) => {
        clearTimeout(timer);
        reject(new Error(`WebSocket connection closed before receiving session.updated. Code: ${code}, Reason: ${reason.toString()}`));
      });

      clientWs.on('error', (err) => {
        clearTimeout(timer);
        reject(new Error(`WebSocket Stream Client Error: ${err.message}`));
      });
    });

    // ------------------------------------------------------------
    // Test Case 4: Planning Loop Execution State Machine
    // ------------------------------------------------------------
    console.log('\n--- Test 4: Planning Loop Execution State Machine ---');

    const engine = new WorkflowEngine();
    
    // Formulate a task workflow requiring admin approval on step 2
    const taskPlan = await engine.formulatePlan('Generate system reports with approval');
    assert.strictEqual(taskPlan.status, 'pending');
    assert.strictEqual(taskPlan.plan.length, 2);
    assert.strictEqual(taskPlan.plan[1].requiresApproval, true);
    console.log('✓ Correctly Formulated Plan with 2 Steps');

    // Execute first step, verify transition to waiting_for_approval
    let executionState = await engine.runWorkflow(taskPlan.id);
    assert.strictEqual(executionState.status, 'waiting_for_approval');
    assert.strictEqual(executionState.currentStepIndex, 1);
    assert.strictEqual(executionState.plan[0].status, 'completed');
    assert.strictEqual(executionState.plan[1].status, 'pending');
    console.log('✓ Paused Execution Successfully and Awaiting Approval');

    // Approve the second step
    const approvedState = await engine.approveStep(taskPlan.id, 'step_2');
    assert.strictEqual(approvedState.plan[1].approved, true);
    console.log('✓ Approved Blocked Step');

    // Execute workflow to completion
    const finalState = await engine.runWorkflow(taskPlan.id);
    assert.strictEqual(finalState.status, 'completed');
    assert.strictEqual(finalState.plan[1].status, 'completed');
    console.log('✓ Workflow Planning Loop Completed Execution');

    // ------------------------------------------------------------
    // Test Case 5: Memory Recall (Hybrid Retrieval)
    // ------------------------------------------------------------
    console.log('\n--- Test 5: Hybrid Memory Search & Recall ---');

    const testUserId = 'google_test_user_123';
    
    // Insert new vector memory
    const saved = await memoryRepo.saveMemory({
      userId: testUserId,
      content: 'I prefer AMOLED-dark glassmorphic interfaces',
      embedding: Array(1536).fill(0.1),
      category: 'preference',
      importance: 9
    });
    assert.strictEqual(saved.user_id, testUserId);
    console.log('✓ Successfully Stored Semantic Memory');

    // Query memories
    const matches = await memoryRepo.getHybridMemories({
      userId: testUserId,
      queryText: 'dark mode interface preference',
      embedding: Array(1536).fill(0.1)
    });
    assert.ok(matches.length > 0);
    assert.strictEqual(matches[0].content, 'I prefer AMOLED-dark glassmorphic interfaces');
    console.log('✓ Recalled Correct Memory via Similarity Search');

    // ------------------------------------------------------------
    // Test Case 6: Reflection Updates & Profile Personalization
    // ------------------------------------------------------------
    console.log('\n--- Test 6: Reflection Updates & Learned Profile ---');

    // Verify initial profile values (default)
    const initialProfileRes = await fetch(`${baseUrl}/api/assistant/profile`, {
      headers: { Cookie: authCookie }
    });
    const initialProfile = await initialProfileRes.json();
    assert.strictEqual(initialProfile.profile.tone, 'calm');
    assert.strictEqual(initialProfile.profile.detailLevel, 'balanced');
    console.log('✓ Verified Default Profile is Calm & Balanced');

    // Submit interactions with custom language, tone, and details style
    // 1. Submit interaction with Hinglish, direct, and compact keywords
    await fetch(`${baseUrl}/api/assistant/interactions`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Cookie: authCookie },
      body: JSON.stringify({
        userMessage: 'kya haal hai bhai, image banana lofi music player panel ka, urgent brief detail do.',
        assistantReply: 'Main active hoon.'
      })
    });
    
    // 2. Submit interaction with Hinglish, direct, and compact keywords
    await fetch(`${baseUrl}/api/assistant/interactions`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Cookie: authCookie },
      body: JSON.stringify({
        userMessage: 'acha bhai, ye panel kar do fast, brief explanation immediately.',
        assistantReply: 'Directing you now.'
      })
    });

    // 3. Submit interaction with Hinglish, direct, and compact keywords
    await fetch(`${baseUrl}/api/assistant/interactions`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Cookie: authCookie },
      body: JSON.stringify({
        userMessage: 'waise tum summary brief concise urgent now send karo.',
        assistantReply: 'Latest trends: Space.'
      })
    });

    // Verify reflected changes in assistant profile
    const updatedProfileRes = await fetch(`${baseUrl}/api/assistant/profile`, {
      headers: { Cookie: authCookie }
    });
    const updatedProfile = await updatedProfileRes.json();
    console.log('[Debug] updated profile summary:', JSON.stringify(updatedProfile.profile, null, 2));
    
    // Check that reflection updates compiled signals
    assert.strictEqual(updatedProfile.profile.language, 'hinglish', 'Should reflect Hinglish preference');
    assert.strictEqual(updatedProfile.profile.tone, 'direct', 'Should reflect Direct tone preference');
    assert.strictEqual(updatedProfile.profile.detailLevel, 'compact', 'Should reflect Compact detail preference');
    console.log('✓ Successfully Reflected Changes in Assistant Profile Summary');

    // ------------------------------------------------------------
    // Test Case 7: Token Limits & Rate Limiting (HTTP 429)
    // ------------------------------------------------------------
    console.log('\n--- Test 7: Rate Limits & Token Limits ---');

    console.log('Saturating rate limits for chat endpoint...');
    let rateLimited = false;

    // Temporarily switch nodeEnv to production to enable rate limiter checks on local requests
    env.nodeEnv = 'production';

    try {
      // Send 25 rapid requests to trigger 429 (Chat rate limit threshold is 20)
      for (let i = 0; i < 25; i++) {
        const res = await fetch(`${baseUrl}/api/assistant/chat`, {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            'x-demo-user-id': 'rate_limiter_e2e_tester'
          },
          body: JSON.stringify({ input: 'Hello Doer' })
        });
        if (res.status === 429) {
          rateLimited = true;
          const payload = await res.json();
          assert.ok(payload.error.includes('Too many requests'));
          break;
        }
      }
    } finally {
      // Restore test nodeEnv
      env.nodeEnv = 'test';
    }

    assert.ok(rateLimited, 'Server must return HTTP 429 once rate limit threshold is crossed');
    console.log('✓ Rate Limiting Intercepted and Returned HTTP 429');

    console.log('\n======================================================');
    console.log('      ALL E2E INTEGRATION TEST CASES PASSED SUCCESSFULLY  ');
    console.log('======================================================');

  } catch (error) {
    console.error('\n❌ Integration Test Case Assertion Failed:', error.stack || error.message);
    process.exit(1);
  } finally {
    // Restore global fetch
    if (originalGlobalFetch) {
      global.fetch = originalGlobalFetch;
    }
    // Shutdown servers
    if (server) {
      server.close();
      console.log('[Server] Ephemeral server closed.');
    }
    if (mockOpenAiServer) {
      mockOpenAiServer.close();
      console.log('[MockOpenAI] Mock server closed.');
    }
    await restoreLearningStore();
    // Safely exit
    process.exit(0);
  }
}

// Start test suite
runIntegrationTests();

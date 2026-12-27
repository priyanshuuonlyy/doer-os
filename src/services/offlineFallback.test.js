/**
 * Doer OS - Assistant Chat Routing Test Suite
 * Executable via Node.js: node src/services/offlineFallback.test.js
 */

import assert from 'assert';

// ─── STAGE 1: Setup Mocks for Node.js environment ───────────────────────────

// Mock global environment variables for Vite compatibility in Node.js
globalThis.import = {
  meta: {
    env: {
      VITE_API_BASE_URL: '',
      VITE_GEMINI_API_KEY: '',
      VITE_KIMI_API_KEY: '',
      VITE_OLLAMA_BASE_URL: 'http://127.0.0.1:11434/api',
      VITE_OLLAMA_MODEL: 'llama3'
    }
  }
};

// Set up global navigator to mimic online/offline status
if (globalThis.navigator) {
  Object.defineProperty(globalThis.navigator, 'onLine', {
    value: true,
    writable: true,
    configurable: true
  });
} else {
  globalThis.navigator = {
    onLine: true
  };
}

// Mock browser IndexedDB implementation in Node.js for tests
const mockDatabaseStore = new Map();
globalThis.indexedDB = {
  open: (dbName, version) => {
    const request = {
      onsuccess: null,
      onerror: null,
      onupgradeneeded: null,
      result: {
        objectStoreNames: {
          contains: (name) => name === 'chat_logs'
        },
        createObjectStore: (name, options) => {
          return {};
        },
        transaction: (storeNames, mode) => {
          return {
            objectStore: (name) => {
              return {
                put: (item) => {
                  mockDatabaseStore.set(item.id, item);
                  const req = { onsuccess: null, onerror: null };
                  setTimeout(() => {
                    if (req.onsuccess) req.onsuccess();
                  }, 0);
                  return req;
                },
                get: (id) => {
                  const item = mockDatabaseStore.get(id);
                  const req = { onsuccess: null, onerror: null, result: item };
                  setTimeout(() => {
                    if (req.onsuccess) req.onsuccess();
                  }, 0);
                  return req;
                },
                getAll: () => {
                  const items = Array.from(mockDatabaseStore.values());
                  const req = { onsuccess: null, onerror: null, result: items };
                  setTimeout(() => {
                    if (req.onsuccess) req.onsuccess();
                  }, 0);
                  return req;
                },
                clear: () => {
                  mockDatabaseStore.clear();
                  const req = { onsuccess: null, onerror: null };
                  setTimeout(() => {
                    if (req.onsuccess) req.onsuccess();
                  }, 0);
                  return req;
                }
              };
            }
          };
        }
      }
    };

    // Simulate async success callback
    setTimeout(() => {
      if (request.onsuccess) {
        request.onsuccess({ target: { result: request.result } });
      }
    }, 1);

    return request;
  }
};

// Simple global fetch mock to intercept Ollama network calls
let fetchMockHandler = null;
globalThis.fetch = async (url, options) => {
  if (fetchMockHandler) {
    return fetchMockHandler(url, options);
  }
  throw new Error('fetch mock handler not defined');
};

// Import the files under test
import { localCache } from './localCache.js';
import { chatWithAssistant } from './dashboardApi.js';

// ─── STAGE 2: Test Definitions ─────────────────────────────────────────────

async function runTests() {
  console.log('======================================================');
  console.log('  DOER OS - AI Provider Integration & Assistant Routing  ');
  console.log('======================================================\n');

  try {
    // -------------------------------------------------------------------------
    // TEST group 1: IndexedDB Cache operations
    // -------------------------------------------------------------------------
    console.log('▶ Running: IndexedDB localCache Tests...');
    
    // Clear state
    await localCache.clearAllLogs();
    
    // Test 1: Save log when offline
    const logData = {
      id: 'test_log_1',
      messages: [{ role: 'user', content: 'hello offline' }],
      syncStatus: 'pending'
    };
    
    console.log('  - Saving chat log locally...');
    const saved = await localCache.saveChatLog(logData);
    assert.strictEqual(saved.id, 'test_log_1');
    assert.strictEqual(saved.syncStatus, 'pending');

    // Test 2: Retrieve pending logs
    console.log('  - Verifying pending logs retrieval...');
    const pending = await localCache.getPendingLogs();
    assert.strictEqual(pending.length, 1);
    assert.strictEqual(pending[0].id, 'test_log_1');

    // Test 3: Update log status to synced
    console.log('  - Verifying log status update...');
    await localCache.updateLogStatus('test_log_1', 'synced');
    const updatedLog = await localCache.getLog('test_log_1');
    assert.strictEqual(updatedLog.syncStatus, 'synced');
    
    const pendingAfterUpdate = await localCache.getPendingLogs();
    assert.strictEqual(pendingAfterUpdate.length, 0);

    // Test 4: Clear all logs
    console.log('  - Verifying cache clearing...');
    await localCache.clearAllLogs();
    const allLogs = await localCache.getAllLogs();
    assert.strictEqual(allLogs.length, 0);
    
    console.log('✓ IndexedDB Cache Tests Passed successfully.\n');

    // -------------------------------------------------------------------------
    // TEST group 2: Assistant chat backend routing & failure propagation
    // -------------------------------------------------------------------------
    console.log('▶ Running: Assistant Chat Backend Routing Tests...');

    // Case A: backend success payload passes through unchanged
    console.log('  - Case A: Backend returns a live assistant response...');
    fetchMockHandler = async (url, options) => {
      assert.ok(url.includes('/api/assistant/chat'));
      const requestBody = JSON.parse(options.body);
      assert.strictEqual(requestBody.model, 'Gemini 3.5');
      assert.strictEqual(requestBody.input, 'Who are you?');
      return {
        ok: true,
        json: async () => ({
          answer: 'DeepSeek says hello.',
          confidence: 0.98,
          followUps: ['Tell me more about Doer OS.'],
          insights: ['Primary backend route reached.'],
          provider: 'deepseek',
        }),
      };
    };

    const responseA = await chatWithAssistant({
      input: 'Who are you?',
      language: 'en-IN',
      model: 'Gemini 3.5',
    });

    assert.strictEqual(responseA.provider, 'deepseek');
    assert.strictEqual(responseA.answer, 'DeepSeek says hello.');
    assert.strictEqual(responseA.confidence, 0.98);
    console.log('    ✓ Backend success response passed through without local fallback.');

    // Case B: backend structured failure propagates to the caller
    console.log('  - Case B: Backend returns AI_PROVIDER_FAILURE...');
    fetchMockHandler = async (url, options) => {
      assert.ok(url.includes('/api/assistant/chat'));
      return {
        ok: false,
        status: 503,
        json: async () => ({
          success: false,
          errorType: 'AI_PROVIDER_FAILURE',
          message: 'AI service temporarily unavailable.',
        }),
      };
    };

    await assert.rejects(
      () =>
        chatWithAssistant({
          input: 'Tell me something',
          language: 'en-IN',
          model: 'Gemini 3.5',
        }),
      /AI service temporarily unavailable\./,
    );
    console.log('    ✓ Structured backend failure surfaced to the client.');

    // Case C: a static host response identifies an invalid API deployment.
    console.log('  - Case C: Assistant route returns a non-JSON response...');
    fetchMockHandler = async () => ({
      ok: false,
      status: 404,
      headers: {
        get: () => 'text/plain; charset=utf-8',
      },
      json: async () => {
        throw new Error('Response is not JSON');
      },
    });

    await assert.rejects(
      () =>
        chatWithAssistant({
          input: 'Are you available?',
          language: 'en-IN',
          model: 'Qwen',
        }),
      /Assistant backend returned a non-JSON response/,
    );
    console.log('    Invalid assistant API deployment surfaced clearly.');

    // Case D: network failure does not synthesize a local AI answer
    console.log('  - Case D: Backend proxy is unreachable...');
    fetchMockHandler = async () => {
      throw new Error('Backend proxy unavailable');
    };

    await assert.rejects(
      () =>
        chatWithAssistant({
          input: 'mosquito dengue malaria',
          language: 'hinglish',
          model: 'Ollama',
        }),
      /Backend proxy unavailable/,
    );
    console.log('    ✓ Client surfaces backend failures instead of fabricating local AI output.');

    console.log('✓ Assistant Chat Backend Routing Tests Passed successfully.\n');

    console.log('======================================================');
    console.log('  ALL TEST CASES PASSED SUCCESSFULLY (MILESTONE 5)');
    console.log('======================================================');
    process.exit(0);

  } catch (error) {
    console.error('\n❌ Test Assertion Failed:', error);
    console.error(error.stack);
    process.exit(1);
  }
}

runTests();

/**
 * Doer OS - AI Provider Adapter Test Suite
 * Executable via Node.js: node backend/src/services/ai/providerAdapter.test.js
 */

import assert from 'assert';

process.env.NODE_ENV = 'test';
process.env.JWT_SECRET = 'test-secret';
process.env.QWEN_API_KEY = 'qwen-test-key';
process.env.QWEN_BASE_URL = 'https://workspace.ap-southeast-1.maas.aliyuncs.com/compatible-mode/v1';
process.env.QWEN_MODEL = 'qwen3.7-plus';
process.env.DEEPSEEK_API_KEY = 'deepseek-test-key';
process.env.DEEPSEEK_MODEL = 'deepseek-chat';
process.env.GEMINI_API_KEY = 'gemini-test-key';

let fetchMockHandler = null;
globalThis.fetch = async (url, options = {}) => {
  if (fetchMockHandler) {
    return fetchMockHandler(url, options);
  }

  throw new Error('fetch mock handler not defined');
};

const {
  generateStructuredAssistantResponse,
  getProviderHealthStatus,
  resetProviderHealth,
} = await import('./providerAdapter.js');
const { createPollinationsProvider } = await import('./providers/pollinationsProvider.js');
const { createOllamaProvider } = await import('./providers/ollamaProvider.js');
const { env } = await import('../../config/env.js');

function createGeminiSuccessResponse(answer) {
  return {
    ok: true,
    json: async () => ({
      candidates: [
        {
          content: {
            parts: [
              {
                text: JSON.stringify({
                  answer,
                  confidence: 0.92,
                  followUps: ['What should I do next?'],
                  insights: ['Gemini fallback path used.'],
                }),
              },
            ],
          },
        },
      ],
    }),
  };
}

async function runTests() {
  console.log('--- Starting AI Provider Adapter Test Suite ---');

  try {
    console.log('Running: Qwen primary provider request...');
    fetchMockHandler = async (url, options = {}) => {
      assert.strictEqual(
        url,
        'https://workspace.ap-southeast-1.maas.aliyuncs.com/compatible-mode/v1/chat/completions',
      );
      assert.strictEqual(options.headers.Authorization, 'Bearer qwen-test-key');

      const requestBody = JSON.parse(options.body);
      assert.strictEqual(requestBody.model, 'qwen3.7-plus');

      return {
        ok: true,
        json: async () => ({
          choices: [
            {
              message: {
                content: JSON.stringify({
                  answer: 'Qwen primary response.',
                  confidence: 0.99,
                  followUps: ['Need anything else?'],
                  insights: ['Qwen primary provider reached.'],
                }),
              },
            },
          ],
        }),
      };
    };

    const primaryResponse = await generateStructuredAssistantResponse({
      input: 'Who are you?',
      language: 'hinglish',
      mode: 'chat',
    });

    assert.strictEqual(primaryResponse.provider, 'qwen');
    assert.strictEqual(primaryResponse.answer, 'Qwen primary response.');
    assert.strictEqual(primaryResponse.confidence, 0.99);
    assert.ok(!primaryResponse.isFallback);
    console.log('Qwen primary provider request passed.');

    console.log('Running: DeepSeek fallback after Qwen failure...');
    let callIndex = 0;
    fetchMockHandler = async (url) => {
      callIndex += 1;

      if (url.includes('workspace.ap-southeast-1.maas.aliyuncs.com')) {
        return {
          ok: false,
          status: 503,
          json: async () => ({
            error: {
              message: 'Qwen service unavailable.',
            },
          }),
        };
      }

      if (url.includes('api.deepseek.com')) {
        return {
          ok: true,
          json: async () => ({
            choices: [
              {
                message: {
                  content: JSON.stringify({
                    answer: 'DeepSeek fallback response.',
                    confidence: 0.92,
                    followUps: ['What should I do next?'],
                    insights: ['DeepSeek fallback path used.'],
                  }),
                },
              },
            ],
          }),
        };
      }

      throw new Error(`Unexpected fetch URL: ${url}`);
    };

    const deepseekFallbackResponse = await generateStructuredAssistantResponse({
      input: 'Tell me something useful.',
      language: 'en-IN',
      mode: 'chat',
    });

    assert.strictEqual(callIndex, 2);
    assert.strictEqual(deepseekFallbackResponse.provider, 'deepseek');
    assert.strictEqual(deepseekFallbackResponse.answer, 'DeepSeek fallback response.');
    assert.strictEqual(deepseekFallbackResponse.isFallback, true);
    assert.strictEqual(deepseekFallbackResponse.meta.fallbackProvider, 'deepseek');
    console.log('DeepSeek fallback after Qwen failure passed.');

    console.log('Running: Gemini fallback when Qwen and DeepSeek fail...');
    callIndex = 0;
    fetchMockHandler = async (url) => {
      callIndex += 1;

      if (url.includes('generativelanguage.googleapis.com')) {
        return createGeminiSuccessResponse('Gemini fallback response.');
      }

      return {
        ok: false,
        status: 503,
        json: async () => ({
          error: {
            message: `Provider failure at ${url}`,
          },
        }),
      };
    };

    const geminiFallbackResponse = await generateStructuredAssistantResponse({
      input: 'Are you there?',
      language: 'en-IN',
      mode: 'chat',
    });

    assert.strictEqual(callIndex, 3);
    assert.strictEqual(geminiFallbackResponse.provider, 'gemini');
    assert.strictEqual(geminiFallbackResponse.isFallback, true);
    assert.strictEqual(geminiFallbackResponse.meta.fallbackProvider, 'gemini');
    console.log('Gemini fallback when Qwen and DeepSeek fail passed.');

    console.log('Running: Structured failure when all providers fail...');
    callIndex = 0;
    fetchMockHandler = async (url) => {
      callIndex += 1;

      return {
        ok: false,
        status: 503,
        json: async () => ({
          error: {
            message: `Provider failure at ${url}`,
          },
        }),
      };
    };

    const failureResponse = await generateStructuredAssistantResponse({
      input: 'Are you there?',
      language: 'hinglish',
      mode: 'chat',
    });

    assert.strictEqual(callIndex, 3);
    assert.strictEqual(failureResponse.success, false);
    assert.strictEqual(failureResponse.errorType, 'AI_PROVIDER_FAILURE');
    assert.strictEqual(
      failureResponse.message,
      'AI service temporarily unavailable.',
    );
    console.log('Structured AI provider failure passed.');

    console.log('Running: Circuit breaker cooldown skips failing auth provider...');
    resetProviderHealth();
    let cbCalls = [];
    fetchMockHandler = async (url) => {
      cbCalls.push(url);

      if (url.includes('workspace.ap-southeast-1.maas.aliyuncs.com')) {
        return {
          ok: false,
          status: 401,
          json: async () => ({
            error: { message: 'Invalid Qwen API key.' },
          }),
        };
      }

      if (url.includes('api.deepseek.com')) {
        return {
          ok: true,
          json: async () => ({
            choices: [
              {
                message: {
                  content: JSON.stringify({
                    answer: 'DeepSeek succeeded while Qwen is in cooldown.',
                    confidence: 0.94,
                    followUps: ['Continue'],
                    insights: ['Circuit breaker active'],
                  }),
                },
              },
            ],
          }),
        };
      }

      throw new Error(`Unexpected fetch URL: ${url}`);
    };

    const cbFirst = await generateStructuredAssistantResponse({
      input: 'First turn',
      language: 'en-IN',
      mode: 'chat',
      _enableCircuitBreaker: true,
    });
    assert.strictEqual(cbFirst.provider, 'deepseek');
    assert.strictEqual(cbCalls.length, 2);

    const healthSnapshot = getProviderHealthStatus();
    const qwenHealth = healthSnapshot.find((p) => p.id === 'qwen');
    assert.strictEqual(qwenHealth.status, 'cooldown');
    assert.ok(qwenHealth.cooldownRemainingMs > 0);

    cbCalls = [];
    const cbSecond = await generateStructuredAssistantResponse({
      input: 'Second turn',
      language: 'en-IN',
      mode: 'chat',
      _enableCircuitBreaker: true,
    });
    assert.strictEqual(cbSecond.provider, 'deepseek');
    assert.strictEqual(cbCalls.length, 1);
    assert.ok(cbCalls[0].includes('api.deepseek.com'));
    resetProviderHealth();
    console.log('Circuit breaker cooldown passed.');

    console.log('Running: Pollinations provider payload and fallback parsing...');
    const pollinations = createPollinationsProvider();
    fetchMockHandler = async (url, options = {}) => {
      assert.strictEqual(url, 'https://text.pollinations.ai/openai');
      const reqBody = JSON.parse(options.body);
      assert.strictEqual(reqBody.model, 'openai-fast');
      assert.strictEqual(Object.prototype.hasOwnProperty.call(reqBody, 'temperature'), false);
      return {
        ok: true,
        text: async () =>
          JSON.stringify({
            model: 'openai-fast',
            choices: [
              {
                message: {
                  content: JSON.stringify({
                    answer: 'Pollinations structured reply.',
                    confidence: 0.91,
                    followUps: ['Next question'],
                    insights: ['Clean JSON'],
                  }),
                },
              },
            ],
          }),
      };
    };

    const pollJsonRes = await pollinations.generate({
      input: 'Hello',
      language: 'en-IN',
      mode: 'chat',
    });
    assert.strictEqual(pollJsonRes.provider, 'pollinations');
    assert.strictEqual(pollJsonRes.model, 'openai-fast');
    assert.strictEqual(pollJsonRes.answer, 'Pollinations structured reply.');

    fetchMockHandler = async () => ({
      ok: true,
      text: async () =>
        JSON.stringify({
          model: 'openai-fast',
          choices: [
            {
              message: {
                content: 'Plain text reply from Pollinations.',
              },
            },
          ],
        }),
    });

    const pollPlainRes = await pollinations.generate({
      input: 'Explain briefly',
      language: 'en-IN',
      mode: 'chat',
    });
    assert.strictEqual(pollPlainRes.provider, 'pollinations');
    assert.strictEqual(pollPlainRes.answer, 'Plain text reply from Pollinations.');
    console.log('Pollinations provider payload and fallback parsing passed.');

    console.log('Running: Ollama provider structured JSON and plain-text fallback...');
    const prevOllamaEnabled = env.ollamaEnabled;
    try {
      env.ollamaEnabled = true;
      const ollama = createOllamaProvider();
      assert.strictEqual(ollama.isAvailable(), true);

      fetchMockHandler = async (url, options = {}) => {
        assert.ok(url.endsWith('/chat'));
        const reqBody = JSON.parse(options.body);
        assert.strictEqual(reqBody.model, env.ollamaModel);
        assert.strictEqual(reqBody.format, 'json');
        assert.strictEqual(reqBody.stream, false);
        return {
          ok: true,
          json: async () => ({
            message: {
              content: JSON.stringify({
                answer: 'Ollama structured reply.',
                confidence: 0.9,
                followUps: ['Next step'],
                insights: ['Ran locally'],
              }),
            },
          }),
        };
      };

      const ollamaJsonRes = await ollama.generate({
        input: 'Hello Ollama',
        language: 'en-IN',
        mode: 'chat',
      });
      assert.strictEqual(ollamaJsonRes.provider, 'ollama');
      assert.strictEqual(ollamaJsonRes.meta.localAi, true);
      assert.strictEqual(ollamaJsonRes.answer, 'Ollama structured reply.');

      fetchMockHandler = async () => ({
        ok: true,
        json: async () => ({
          message: {
            content: 'Plain text reply from Ollama.',
          },
        }),
      });

      const ollamaPlainRes = await ollama.generate({
        input: 'Explain briefly',
        language: 'en-IN',
        mode: 'chat',
      });
      assert.strictEqual(ollamaPlainRes.provider, 'ollama');
      assert.strictEqual(ollamaPlainRes.meta.localAi, true);
      assert.strictEqual(ollamaPlainRes.answer, 'Plain text reply from Ollama.');
      console.log('Ollama provider structured JSON and plain-text fallback passed.');
    } finally {
      env.ollamaEnabled = prevOllamaEnabled;
    }

    console.log('\n====================================');
    console.log('ALL AI PROVIDER TESTS PASSED SUCCESSFULLY');
    console.log('====================================');
  } catch (error) {
    console.error('AI Provider Adapter Test Failed:', error.message);
    process.exit(1);
  }
}

runTests();

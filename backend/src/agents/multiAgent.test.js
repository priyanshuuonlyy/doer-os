/**
 * Doer OS - Self-Learning Multi-Agent Architecture Test Suite
 * Executable via Node.js: node backend/src/agents/multiAgent.test.js
 */
import assert from 'assert';
import os from 'os';
import path from 'path';
import { promises as fs } from 'fs';

import { maskPII, computeTextSimilarity } from './piiMasker.js';
import { buildRollingSummary } from './memoryAgent.js';
import { classifyQueryTier, parseSystemIntent } from './routerAgent.js';
import { createMultiAgentSystem } from './multiAgentOrchestrator.js';

async function waitForQueue(ms = 60) {
  await new Promise((resolve) => setTimeout(resolve, ms));
}

async function runTests() {
  console.log('--- Starting Multi-Agent Architecture Test Suite ---');
  const tempDir = await fs.mkdtemp(path.join(os.tmpdir(), 'doer-agents-test-'));

  try {
    // 1. PII masking checks
    console.log('Running: PII masking...');
    const sensitive =
      'Email me at alice@example.com, call +91 98765 43210, key sk-1234567890abcdefghijklmnop, card 4111 1111 1111 1111, ip 192.168.1.25, id 1234-5678-9012';
    const masked = maskPII(sensitive);
    assert.ok(!masked.includes('alice@example.com'), 'Email must be masked');
    assert.ok(!masked.includes('98765 43210'), 'Phone must be masked');
    assert.ok(!masked.includes('sk-1234567890'), 'API key must be masked');
    assert.ok(!masked.includes('4111 1111 1111 1111'), 'Card must be masked');
    assert.ok(!masked.includes('192.168.1.25'), 'IPv4 must be masked');
    assert.ok(!masked.includes('1234-5678-9012'), 'ID number must be masked');
    assert.ok(masked.includes('[REDACTED_EMAIL]'));
    assert.ok(masked.includes('[REDACTED_TOKEN]'));
    console.log('✓ PII masking Passed');

    // 2. Semantic similarity across English & Hinglish
    console.log('Running: Text similarity...');
    assert.strictEqual(computeTextSimilarity('What is Doer OS?', 'what is doer os'), 1);
    assert.ok(computeTextSimilarity('How to deploy doerweb app', 'How do I deploy doerweb app') > 0.45);
    assert.ok(computeTextSimilarity('weather in Delhi', 'python lora training script') < 0.1);
    console.log('✓ Text similarity Passed');

    // 3. Rolling 3-sentence summary
    console.log('Running: Rolling 3-sentence summarizer...');
    const longHistory = [
      { role: 'user', content: 'First message about building a rocket simulator. Extra details follow here.' },
      { role: 'assistant', content: 'Sure, we can design a physics model in Three.js. More explanation here.' },
      { role: 'user', content: 'Add Mars atmospheric entry drag calculations. And heat shield glow.' },
      { role: 'assistant', content: 'I added exponential density and radiative heating equations.' },
      { role: 'user', content: 'Keep it responsive on mobile phones.' },
      { role: 'assistant', content: 'Done, canvas now scales cleanly with devicePixelRatio capped at 2.' },
    ];
    const summary = buildRollingSummary(longHistory, 3);
    const sentences = summary.split(/(?<=[.!?])\s+/).filter(Boolean);
    assert.ok(sentences.length <= 3, `Summary must have <= 3 sentences, got ${sentences.length}`);
    assert.ok(summary.includes('mobile') || summary.includes('canvas'), 'Newest context should be kept');
    console.log('✓ Rolling 3-sentence summarizer Passed');

    // 4. Tiered routing & system intents
    console.log('Running: Tiered routing & system intents...');
    assert.strictEqual(parseSystemIntent('open admin-health')?.target, 'ADMIN-HEALTH');
    assert.strictEqual(classifyQueryTier('hi there', 'chat').tier, 'simple');
    assert.strictEqual(classifyQueryTier('Design a multi-step LoRA architecture pipeline in Python', 'chat').tier, 'complex');
    assert.strictEqual(classifyQueryTier('latest news on AI', 'research').tier, 'research');
    console.log('✓ Tiered routing & system intents Passed');

    // 5. Full orchestrated loop: miss -> cache hit -> feedback correction -> cache invalidated -> RAG top-2 injected
    console.log('Running: End-to-end multi-agent loop with cache & live correction...');
    let llmCalls = 0;
    let lastPromptSent = '';

    const system = createMultiAgentSystem({
      dataDir: tempDir,
      usePostgres: false,
      similarityThreshold: 0.85,
      modelCaller: async (req) => {
        llmCalls += 1;
        lastPromptSent = req.input;
        assert.deepStrictEqual(req.history, [], 'Raw history should be pruned when rolling summary is built');
        return {
          contractVersion: 'doer.chat.v1',
          mode: req.mode,
          provider: 'mock-llm',
          answer: `Mock answer #${llmCalls}`,
          confidence: 0.9,
          insights: [],
          followUps: [],
          sources: [],
        };
      },
    });

    // Turn 1: cold miss -> calls LLM
    const res1 = await system.handleTurn({
      input: 'What is the deployment URL for Doer OS?',
      history: longHistory,
    });
    assert.strictEqual(llmCalls, 1);
    assert.strictEqual(res1.provider, 'mock-llm');
    assert.strictEqual(res1.meta.cacheHit, false);
    assert.ok(res1.meta.pruningTokensSaved > 0, 'Should save tokens by pruning raw history');
    assert.ok(lastPromptSent.includes('[Summary]:'), 'Prompt must include 3-sentence rolling summary');
    await waitForQueue();

    // Turn 2: identical/highly similar query -> semantic cache hit (0 LLM calls!)
    const res2 = await system.handleTurn({
      input: 'what is the deployment url for doer os',
    });
    assert.strictEqual(llmCalls, 1, 'Semantic cache hit must bypass LLM');
    assert.strictEqual(res2.provider, 'semantic-cache');
    assert.strictEqual(res2.meta.cacheHit, true);
    assert.ok(res2.meta.tokensSaved > 0, 'Cache hit must report saved tokens');
    await waitForQueue();

    // Turn 3: user submits correction -> invalidates cache & immediately indexes RAG memory
    const fb = await system.submitFeedback({
      query: 'What is the deployment URL for Doer OS?',
      contextUsed: res1.meta.contextUsed,
      response: res1.answer,
      rating: 'down',
      correction: 'The official production URL for Doer OS is https://doerweb.web.app on Firebase Hosting.',
    });
    assert.strictEqual(fb.accepted, true);
    assert.strictEqual(fb.memoryIndexed, true);
    assert.ok(fb.cacheInvalidated >= 1, 'Stale cache entry matching corrected query must be invalidated');

    // Add 2 more unrelated/related memories to verify strictly top-2 limit
    await system.memoryAgent.indexCorrection({
      query: 'deployment URL Firebase',
      correction: 'Firebase project ID is doerweb.',
    });
    await system.memoryAgent.indexCorrection({
      query: 'deployment URL hosting',
      correction: 'Static output folder is dist.',
    });

    // Turn 4: next similar query must MISS invalidated cache, call LLM, and inject top-2 RAG memories including correction!
    const res4 = await system.handleTurn({
      input: 'What is the deployment URL for Doer OS?',
    });
    assert.strictEqual(llmCalls, 2, 'After correction invalidated cache, LLM should run with new RAG context');
    assert.ok(lastPromptSent.includes('[Memory]:'), 'Corrected knowledge must be injected into prompt');
    assert.ok(lastPromptSent.includes('doerweb.web.app'), 'Latest correction text must surface in prompt');
    assert.ok(res4.meta.memoryHits <= 2, `Must return strictly top-2 snippets, got ${res4.meta.memoryHits}`);
    await waitForQueue();

    // Turn 5: verify health snapshot & JSONL anonymity
    const health = await system.getHealthSnapshot();
    assert.ok(health.totalLoggedInteractions >= 4);
    assert.strictEqual(health.thumbsDown, 1);
    assert.strictEqual(health.correctionsCount, 1);
    assert.ok(health.cacheHits >= 1);
    assert.ok(health.cacheHitRate > 0);
    assert.ok(health.estimatedTokensSaved > 0);
    assert.ok(health.lastMemoryUpdateAt);
    assert.strictEqual(health.safety.piiMaskingEnabled, true);

    const logContent = await fs.readFile(system.evaluatorAgent.logFilePath, 'utf8');
    const parsedLines = logContent.trim().split(/\r?\n/).map((line) => JSON.parse(line));
    for (const line of parsedLines) {
      assert.strictEqual(line.anonymized, true);
      assert.strictEqual(line.userId, undefined, 'Logs must not store userId');
      assert.strictEqual(line.email, undefined, 'Logs must not store email');
    }
    console.log('✓ End-to-end multi-agent loop Passed');

    console.log('\n================================================');
    console.log('ALL MULTI-AGENT ARCHITECTURE TESTS PASSED');
    console.log('================================================');
  } finally {
    await fs.rm(tempDir, { recursive: true, force: true }).catch(() => {});
  }
}

runTests().catch((err) => {
  console.error('❌ Multi-Agent Test Failed:', err);
  process.exit(1);
});

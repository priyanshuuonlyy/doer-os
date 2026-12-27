import { createApp } from './backend/src/app.js';
import { env } from './backend/src/config/env.js';

// Setup port and start server
const PORT = 4001;
const app = createApp();

console.log('Starting mock server for user simulation on port', PORT);
const server = app.listen(PORT, async () => {
  console.log(`Simulation server listening on http://localhost:${PORT}`);
  
  try {
    await runSimulation();
  } catch (err) {
    console.error('Simulation run failed:', err);
  } finally {
    console.log('Shutting down simulation server...');
    server.close();
  }
});

async function simulateUser(userId, userIndex) {
  const userPrefix = `[User ${userIndex} (${userId})]`;
  const results = {
    userId,
    steps: []
  };

  const headers = {
    'Content-Type': 'application/json',
    'x-demo-user-id': userId
  };

  const baseUrl = `http://localhost:${PORT}`;

  try {
    // Step 1: Health check
    const healthStart = Date.now();
    const healthRes = await fetch(`${baseUrl}/api/health`);
    const healthJson = await healthRes.json();
    results.steps.push({
      name: 'health',
      status: healthRes.status,
      durationMs: Date.now() - healthStart,
      ok: healthJson.ok === true
    });

    // Step 2: Bootstrap Dashboard
    const bootStart = Date.now();
    const bootRes = await fetch(`${baseUrl}/api/dashboard/bootstrap`, {
      headers
    });
    const bootJson = await bootRes.json();
    const hasDashboard = bootJson && bootJson.dashboard && typeof bootJson.dashboard === 'object';
    const hasWidgets = hasDashboard && Array.isArray(bootJson.dashboard.widgets);
    results.steps.push({
      name: 'bootstrap',
      status: bootRes.status,
      durationMs: Date.now() - bootStart,
      ok: hasDashboard && hasWidgets,
      details: hasDashboard ? `Widgets: ${bootJson.dashboard.widgets.length}` : 'No dashboard'
    });

    // Step 3: Assistant Chat
    const chatQueries = [
      'Hello Doer, how are you?',
      'Who is the owner of Doer OS?',
      'Tell me about mosquito research on dengue',
      'Generate an image of a cyber banana studio',
      'What can you do?'
    ];
    // Pick query based on user index
    const query = chatQueries[userIndex % chatQueries.length];
    const chatStart = Date.now();
    const chatRes = await fetch(`${baseUrl}/api/assistant/chat`, {
      method: 'POST',
      headers,
      body: JSON.stringify({ input: query, language: 'en-IN' })
    });
    const chatJson = await chatRes.json();
    const hasAnswer = chatJson && chatJson.answer && chatJson.answer.trim().length > 0;
    const isErrorAnswer = hasAnswer && (
      chatJson.answer.includes('technical issues') ||
      chatJson.answer.includes('no live AI provider is configured')
    );
    results.steps.push({
      name: 'chat',
      status: chatRes.status,
      durationMs: Date.now() - chatStart,
      ok: hasAnswer && !isErrorAnswer,
      query,
      answer: chatJson?.answer,
      provider: chatJson?.provider,
      isFallback: chatJson?.isFallback
    });

    // Step 4: Media Search
    const searchQueries = [
      'lofi study',
      'synthwave energy',
      'relaxing acoustic',
      'pop music hits',
      'ambient focus'
    ];
    const searchQuery = searchQueries[userIndex % searchQueries.length];
    const searchStart = Date.now();
    const searchRes = await fetch(`${baseUrl}/api/media/search`, {
      method: 'POST',
      headers,
      body: JSON.stringify({ query: searchQuery, mode: 'music' })
    });
    const searchJson = await searchRes.json();
    const hasResults = searchJson && Array.isArray(searchJson.results);
    const resultCount = hasResults ? searchJson.results.length : 0;
    results.steps.push({
      name: 'media_search',
      status: searchRes.status,
      durationMs: Date.now() - searchStart,
      ok: hasResults,
      query: searchQuery,
      resultCount
    });

  } catch (err) {
    console.error(`${userPrefix} encountered exception:`, err);
    results.exception = err.message;
  }

  return results;
}

async function runSimulation() {
  console.log('--- Starting Concurrent 20 User Simulation ---');
  const numUsers = 20;
  const promises = [];

  for (let i = 0; i < numUsers; i++) {
    const userId = `fake-user-${i}-${Math.random().toString(36).slice(2, 6)}`;
    promises.push(simulateUser(userId, i));
  }

  const allResults = await Promise.all(promises);

  console.log('\n--- Simulation Finished. Analyzing Results ---');
  let totalSteps = 0;
  let passedSteps = 0;
  let failedSteps = [];

  allResults.forEach((userRes, idx) => {
    console.log(`User ${idx + 1} (${userRes.userId}):`);
    if (userRes.exception) {
      console.log(`  ❌ EXCEPTION: ${userRes.exception}`);
      failedSteps.push({ userId: userRes.userId, step: 'all', reason: userRes.exception });
      return;
    }

    userRes.steps.forEach(step => {
      totalSteps++;
      if (step.ok) {
        passedSteps++;
        console.log(`  ✓ ${step.name}: OK (${step.durationMs}ms)`);
      } else {
        console.log(`  ❌ ${step.name}: FAILED (Status: ${step.status}, ${step.durationMs}ms)`);
        if (step.name === 'chat') {
          console.log(`     Prompt: "${step.query}"`);
          console.log(`     Answer: "${step.answer}"`);
          console.log(`     Provider: "${step.provider}"`);
        }
        failedSteps.push({ userId: userRes.userId, step: step.name, details: step });
      }
    });
  });

  console.log('\n======================================');
  console.log(`Total Simulated Users: ${numUsers}`);
  console.log(`Total Operations Checked: ${totalSteps}`);
  console.log(`Passed Operations: ${passedSteps}`);
  console.log(`Failed Operations: ${totalSteps - passedSteps}`);
  console.log('======================================\n');

  if (failedSteps.length > 0) {
    console.log('Details of Failures:');
    console.log(JSON.stringify(failedSteps, null, 2));
  } else {
    console.log('🎉 ALL USER SIMULATION TASKS COMPLETED PERFECTLY WITH ZERO FAILURES!');
  }
}

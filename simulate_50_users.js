import { createApp } from './backend/src/app.js';
import { env } from './backend/src/config/env.js';

const PORT = 4001;
const app = createApp();

console.log('Booting mock server on port', PORT, 'for 50-user load simulation...');
const server = app.listen(PORT, async () => {
  console.log(`Simulation server active on http://localhost:${PORT}`);
  try {
    await runSimulation();
  } catch (err) {
    console.error('Simulation execution failed:', err);
  } finally {
    console.log('Stopping simulation server...');
    server.close();
  }
});

async function simulateUser(userIndex) {
  const userId = `sim-user-${userIndex}-${Math.random().toString(36).slice(2, 6)}`;
  const headers = {
    'Content-Type': 'application/json',
    'x-demo-user-id': userId
  };
  const baseUrl = `http://localhost:${PORT}`;
  const steps = [];

  // Group assignment
  const groupIndex = Math.floor(userIndex / 10); // 0 to 4
  const handle = `creator_${userIndex}_${Math.random().toString(36).slice(2, 6)}`;

  try {
    // Step 0: Health check (All users do this first)
    const healthStart = Date.now();
    const healthRes = await fetch(`${baseUrl}/api/health`);
    const healthJson = await healthRes.json();
    steps.push({
      name: 'health',
      endpoint: '/api/health',
      status: healthRes.status,
      durationMs: Date.now() - healthStart,
      ok: healthRes.status === 200 && healthJson.ok === true
    });

    // Step 1: Bootstrap Dashboard (All users do this to initialize session)
    const bootStart = Date.now();
    const bootRes = await fetch(`${baseUrl}/api/dashboard/bootstrap`, { headers });
    const bootJson = await bootRes.json();
    steps.push({
      name: 'bootstrap',
      endpoint: '/api/dashboard/bootstrap',
      status: bootRes.status,
      durationMs: Date.now() - bootStart,
      ok: bootRes.status === 200 && bootJson && typeof bootJson.dashboard === 'object'
    });

    if (groupIndex === 0) {
      // Group 1: Chat & Multi-Language Interaction
      const queries = [
        { text: 'Hello Doer, how are you?', lang: 'en-IN' },
        { text: 'Namaste Doer, kaise ho aap?', lang: 'hi-IN' },
        { text: 'Doer, what can you do?', lang: 'en-IN' },
        { text: 'mujhe ek study schedule banana hai, help karo.', lang: 'hinglish' }
      ];
      const selectedQuery = queries[userIndex % queries.length];
      const chatStart = Date.now();
      const chatRes = await fetch(`${baseUrl}/api/assistant/chat`, {
        method: 'POST',
        headers,
        body: JSON.stringify({ input: selectedQuery.text, language: selectedQuery.lang })
      });
      const chatJson = await chatRes.json();
      steps.push({
        name: 'chat_multi_lang',
        endpoint: '/api/assistant/chat',
        status: chatRes.status,
        durationMs: Date.now() - chatStart,
        ok: chatRes.status === 200 && chatJson && typeof chatJson.answer === 'string' && chatJson.answer.length > 0,
        details: `Query: "${selectedQuery.text}", Lang: ${chatJson.language}, Provider: ${chatJson.provider}`
      });

      // Secondary check: auth session details
      const authSessionStart = Date.now();
      const authSessionRes = await fetch(`${baseUrl}/api/auth/session`, { headers });
      const authSessionJson = await authSessionRes.json();
      steps.push({
        name: 'auth_session_check',
        endpoint: '/api/auth/session',
        status: authSessionRes.status,
        durationMs: Date.now() - authSessionStart,
        ok: authSessionRes.status === 200 && 'authenticated' in authSessionJson
      });

    } else if (groupIndex === 1) {
      // Group 2: Media & YouTube Rhythms
      const mediaQueries = ['lofi study', 'synthwave energy', 'relaxing acoustic', 'pop music hits', 'ambient focus'];
      const query = mediaQueries[userIndex % mediaQueries.length];
      const mediaStart = Date.now();
      const mediaRes = await fetch(`${baseUrl}/api/media/search`, {
        method: 'POST',
        headers,
        body: JSON.stringify({ query, mode: 'music' })
      });
      const mediaJson = await mediaRes.json();
      steps.push({
        name: 'media_search',
        endpoint: '/api/media/search',
        status: mediaRes.status,
        durationMs: Date.now() - mediaStart,
        ok: mediaRes.status === 200 && Array.isArray(mediaJson.results),
        details: `Query: "${query}", Count: ${mediaJson.results?.length ?? 0}`
      });

      // Get related tracks
      const relatedStart = Date.now();
      const relatedRes = await fetch(`${baseUrl}/api/media/related?genre=Study`, { headers });
      const relatedJson = await relatedRes.json();
      steps.push({
        name: 'media_related',
        endpoint: '/api/media/related',
        status: relatedRes.status,
        durationMs: Date.now() - relatedStart,
        ok: relatedRes.status === 200 && Array.isArray(relatedJson),
        details: `Count: ${relatedJson.length ?? 0}`
      });

    } else if (groupIndex === 2) {
      // Group 3: Proprietary Registry & Research Queries
      const registryQueries = [
        'who is the owner of Doer OS?',
        'tell me about mosquito research on dengue',
        'is there any copyright info for Doer OS?',
        'legal status of Priyanshu Deshwal'
      ];
      const query = registryQueries[userIndex % registryQueries.length];
      const resStart = Date.now();
      const resRes = await fetch(`${baseUrl}/api/assistant/chat`, {
        method: 'POST',
        headers,
        body: JSON.stringify({ input: query, language: 'en-IN' })
      });
      const resJson = await resRes.json();
      steps.push({
        name: 'proprietary_research',
        endpoint: '/api/assistant/chat',
        status: resRes.status,
        durationMs: Date.now() - resStart,
        ok: resRes.status === 200 && resJson && typeof resJson.answer === 'string' && resJson.answer.length > 0,
        details: `Query: "${query}", Res: "${resJson.answer?.slice(0, 40)}..."`
      });

      // Federated search call
      const fedStart = Date.now();
      const fedRes = await fetch(`${baseUrl}/api/search/federated`, {
        method: 'POST',
        headers,
        body: JSON.stringify({ query: 'dengue vaccine news' })
      });
      const fedJson = await fedRes.json();
      steps.push({
        name: 'federated_search',
        endpoint: '/api/search/federated',
        status: fedRes.status,
        durationMs: Date.now() - fedStart,
        ok: fedRes.status === 200 && Array.isArray(fedJson.results),
        details: `Count: ${fedJson.results?.length ?? 0}`
      });

    } else if (groupIndex === 3) {
      // Group 4: Graphics & Banana Pro Studio
      const imagePrompts = [
        'generate image of a cyber banana studio',
        'create image of a glowing purple galaxy sphere',
        'paint a futuristic workspace in neon violet and cyan',
        'draw a minimalist 3D orb companion'
      ];
      const query = imagePrompts[userIndex % imagePrompts.length];
      const imgStart = Date.now();
      const imgRes = await fetch(`${baseUrl}/api/assistant/chat`, {
        method: 'POST',
        headers,
        body: JSON.stringify({ input: query, language: 'en-IN' })
      });
      const imgJson = await imgRes.json();
      steps.push({
        name: 'image_generation',
        endpoint: '/api/assistant/chat',
        status: imgRes.status,
        durationMs: Date.now() - imgStart,
        ok: imgRes.status === 200 && imgJson && typeof imgJson.answer === 'string' && imgJson.answer.length > 0,
        details: `Query: "${query}", ImageUrl: "${imgJson.imageUrl ? imgJson.imageUrl.slice(0, 50) : 'none'}..."`
      });

    } else if (groupIndex === 4) {
      // Group 5: Identity & Creator Workspace
      // 1. Check handle availability
      const checkStart = Date.now();
      const checkRes = await fetch(`${baseUrl}/api/auth/identity/check?handle=${handle}`, { headers });
      const checkJson = await checkRes.json();
      steps.push({
        name: 'identity_check',
        endpoint: '/api/auth/identity/check',
        status: checkRes.status,
        durationMs: Date.now() - checkStart,
        ok: checkRes.status === 200 && checkJson && 'available' in checkJson
      });

      // 2. Register identity
      const regStart = Date.now();
      const regRes = await fetch(`${baseUrl}/api/auth/identity/register`, {
        method: 'POST',
        headers,
        body: JSON.stringify({
          handle,
          interests: ['ai', 'coding'],
          energyTag: 'Cosmic Spark',
          orbBlurb: 'Registered by load tester.'
        })
      });
      const regJson = await regRes.json();
      steps.push({
        name: 'identity_register',
        endpoint: '/api/auth/identity/register',
        status: regRes.status,
        durationMs: Date.now() - regStart,
        ok: regRes.status === 200 && regJson && regJson.success === true,
        details: regJson?.error ?? 'Registered'
      });

      // 3. Share a research document
      const shareStart = Date.now();
      const shareRes = await fetch(`${baseUrl}/api/auth/identity/researches`, {
        method: 'POST',
        headers,
        body: JSON.stringify({
          handle,
          researchData: {
            title: `Simulated Research Task ${userIndex}`,
            summary: `This is a simulated research document for user index ${userIndex}.`,
            query: 'dengue transmission vectors'
          }
        })
      });
      const shareJson = await shareRes.json();
      steps.push({
        name: 'research_share',
        endpoint: '/api/auth/identity/researches',
        status: shareRes.status,
        durationMs: Date.now() - shareStart,
        ok: shareRes.status === 200 && shareJson && shareJson.success === true
      });

      // 4. Retrieve researches
      const getResStart = Date.now();
      const getResRes = await fetch(`${baseUrl}/api/auth/identity/researches`, { headers });
      const getResJson = await getResRes.json();
      steps.push({
        name: 'researches_fetch',
        endpoint: '/api/auth/identity/researches',
        status: getResRes.status,
        durationMs: Date.now() - getResStart,
        ok: getResRes.status === 200 && Array.isArray(getResJson)
      });
    }

  } catch (err) {
    steps.push({
      name: 'exception',
      endpoint: 'multiple',
      status: 500,
      durationMs: 0,
      ok: false,
      details: err.message
    });
  }

  return { userIndex, userId, steps };
}

async function runSimulation() {
  const numUsers = 50;
  console.log(`\n--- Dispatching ${numUsers} User Workloads Concurrently ---`);
  
  const promises = [];
  for (let i = 0; i < numUsers; i++) {
    promises.push(simulateUser(i));
  }

  const results = await Promise.all(promises);
  console.log('\n--- Simulation Completed. Reviewing Metrics ---');

  // Aggregated analytics
  const endpointMetrics = {};
  let totalSuccessfulOperations = 0;
  let totalFailedOperations = 0;
  const failureDetails = [];

  results.forEach((userResult) => {
    userResult.steps.forEach((step) => {
      const ep = step.endpoint;
      if (!endpointMetrics[ep]) {
        endpointMetrics[ep] = {
          count: 0,
          successes: 0,
          failures: 0,
          latencies: []
        };
      }

      endpointMetrics[ep].count++;
      if (step.ok) {
        endpointMetrics[ep].successes++;
        totalSuccessfulOperations++;
      } else {
        endpointMetrics[ep].failures++;
        totalFailedOperations++;
        failureDetails.push({
          userIndex: userResult.userIndex,
          userId: userResult.userId,
          stepName: step.name,
          endpoint: step.endpoint,
          status: step.status,
          details: step.details || 'N/A'
        });
      }
      endpointMetrics[ep].latencies.push(step.durationMs);
    });
  });

  // Print results
  console.log('\n======================================================');
  console.log(`  SIMULATION SUMMARY FOR ${numUsers} CONCURRENT USERS`);
  console.log('======================================================');
  console.log(`Total Operations Executed: ${totalSuccessfulOperations + totalFailedOperations}`);
  console.log(`Successful Operations:     ${totalSuccessfulOperations} (${((totalSuccessfulOperations / (totalSuccessfulOperations + totalFailedOperations)) * 100).toFixed(2)}%)`);
  console.log(`Failed Operations:         ${totalFailedOperations}`);
  console.log('------------------------------------------------------');
  console.log('Endpoint performance break-down:');
  console.log('------------------------------------------------------');
  
  Object.keys(endpointMetrics).forEach((ep) => {
    const data = endpointMetrics[ep];
    const avgLatency = (data.latencies.reduce((a, b) => a + b, 0) / data.latencies.length).toFixed(1);
    const minLatency = Math.min(...data.latencies);
    const maxLatency = Math.max(...data.latencies);
    console.log(`Endpoint: ${ep.padEnd(30)} | Count: ${String(data.count).padStart(3)} | OK: ${String(data.successes).padStart(3)} | Fail: ${String(data.failures).padStart(3)} | Latency: Avg ${avgLatency}ms (Min ${minLatency}ms, Max ${maxLatency}ms)`);
  });
  console.log('======================================================\n');

  if (failureDetails.length > 0) {
    console.log('❌ Failure Details list:');
    console.log(JSON.stringify(failureDetails, null, 2));
  } else {
    console.log('🎉 ALL 50 USER WORKLOADS AND FEATURE FLOWS COMPLETED WITH 100% SUCCESS!');
  }
}

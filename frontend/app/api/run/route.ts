import { NextResponse } from 'next/server';
import { verifyAuth } from '../../../lib/services/auth-helper';
import { checkUserUsage, recordRunAndTokens } from '../../../lib/services/usage-enforcer';

export async function POST(request: Request) {
  // 1. Authenticate the user using Firebase Auth helper
  const user = await verifyAuth(request);
  if (!user) {
    return NextResponse.json(
      { error: 'Unauthorized: Invalid or missing authentication credentials.' },
      { status: 401 }
    );
  }

  // 2. Parse and validate request body
  let body;
  try {
    body = await request.json();
  } catch (err) {
    return NextResponse.json({ error: 'Invalid JSON request body.' }, { status: 400 });
  }

  const { model, prompt, systemPrompt } = body;
  if (!model || !prompt) {
    return NextResponse.json(
      { error: 'Missing required parameters: model and prompt must be specified.' },
      { status: 400 }
    );
  }

  try {
    // 3. Enforce monthly usage tier limits (Free: 100/mo, Pro: 1000/mo)
    const usageCheck = await checkUserUsage(user.uid);
    if (!usageCheck.allowed) {
      return NextResponse.json(
        {
          error: 'UsageLimitExceeded',
          message: usageCheck.message,
          runCount: usageCheck.runCount,
          runLimit: usageCheck.runLimit,
        },
        { status: 429 }
      );
    }

    // 4. Simulate assistant model execution & token calculations
    // (In production, this routes to the AI adapter, e.g., GitHub Models, Gemini, OpenAI)
    const simulatedResponse = `[Simulated Response from ${model}]: Processes completed successfully for prompt: "${prompt.slice(0, 60)}..."`;
    
    // Estimate token lengths from input prompt and output response
    const estimatedInputTokens = Math.max(10, Math.ceil(prompt.length / 4) + Math.ceil((systemPrompt?.length || 0) / 4));
    const estimatedOutputTokens = Math.max(5, Math.ceil(simulatedResponse.length / 4));

    // 5. Commit usage metrics and token costs to Firestore usage collection
    const chargeInfo = await recordRunAndTokens(
      user.uid,
      model,
      estimatedInputTokens,
      estimatedOutputTokens
    );

    return NextResponse.json({
      success: true,
      model,
      response: simulatedResponse,
      usage: {
        runCount: usageCheck.runCount + 1,
        runLimit: usageCheck.runLimit,
        ...chargeInfo,
      },
    });

  } catch (error: any) {
    console.error('Error executing run API route:', error);
    return NextResponse.json(
      { error: error.message || 'Internal Server Error' },
      { status: 500 }
    );
  }
}

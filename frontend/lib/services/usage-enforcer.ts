import { adminDb } from '../firebase/adminApp';
import { calculateTokenCost } from '../utils/token-costs';

export interface UsageCheckResult {
  allowed: boolean;
  tier: 'free' | 'pro';
  runCount: number;
  runLimit: number;
  message?: string;
}

const TIER_LIMITS = {
  free: 100,
  pro: 1000,
};

/**
 * Checks if a user is allowed to run a task/query based on usage tier limit enforcement.
 */
export async function checkUserUsage(userId: string): Promise<UsageCheckResult> {
  if (!adminDb) {
    throw new Error('Firebase Admin DB is not initialized.');
  }

  // 1. Get the user profile to determine their subscription tier
  const userRef = adminDb.collection('users').doc(userId);
  const userSnap = await userRef.get();
  
  let tier: 'free' | 'pro' = 'free';
  if (userSnap.exists) {
    const data = userSnap.data();
    if (data?.tier === 'pro') {
      tier = 'pro';
    }
  }

  const limit = TIER_LIMITS[tier];

  // 2. Fetch the usage document for the current user and month
  const now = new Date();
  const year = now.getFullYear();
  const month = now.getMonth() + 1; // 1-indexed
  const usageDocId = `${userId}_${year}_${month}`;
  
  const usageRef = adminDb.collection('usage').doc(usageDocId);
  const usageSnap = await usageRef.get();

  let runCount = 0;
  if (usageSnap.exists) {
    runCount = usageSnap.data()?.runCount || 0;
  }

  if (runCount >= limit) {
    return {
      allowed: false,
      tier,
      runCount,
      runLimit: limit,
      message: `Usage limit exceeded for this month. Your tier (${tier.toUpperCase()}) permits ${limit} runs/mo. Please upgrade or contact support.`,
    };
  }

  return {
    allowed: true,
    tier,
    runCount,
    runLimit: limit,
  };
}

/**
 * Atomic updates using transactions to record execution and track consumed tokens/credits.
 */
export async function recordRunAndTokens(
  userId: string,
  model: string,
  inputTokensOrText: number | string,
  outputTokensOrText: number | string
) {
  if (!adminDb) {
    throw new Error('Firebase Admin DB is not initialized.');
  }

  const now = new Date();
  const year = now.getFullYear();
  const month = now.getMonth() + 1;
  const usageDocId = `${userId}_${year}_${month}`;
  const usageRef = adminDb.collection('usage').doc(usageDocId);

  // Calculate tokens and cost using the helper service
  const { inputTokens, outputTokens, totalTokens, costUSD } = calculateTokenCost(
    model,
    inputTokensOrText,
    outputTokensOrText
  );

  // Execute database transaction to record the run atomically
  await adminDb.runTransaction(async (transaction) => {
    const usageSnap = await transaction.get(usageRef);
    
    if (!usageSnap.exists) {
      transaction.set(usageRef, {
        userId,
        year,
        month,
        runCount: 1,
        tokenCount: totalTokens,
        costSum: costUSD,
        lastRunAt: Date.now(),
      });
    } else {
      const data = usageSnap.data()!;
      transaction.update(usageRef, {
        runCount: (data.runCount || 0) + 1,
        tokenCount: (data.tokenCount || 0) + totalTokens,
        costSum: Number(((data.costSum || 0) + costUSD).toFixed(8)),
        lastRunAt: Date.now(),
      });
    }
  });

  return {
    inputTokens,
    outputTokens,
    totalTokens,
    costUSD,
  };
}

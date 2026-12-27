import { NextResponse } from 'next/server';
import { verifyAuth } from '../../../lib/services/auth-helper';
import { checkUserUsage } from '../../../lib/services/usage-enforcer';

export async function GET(request: Request) {
  const user = await verifyAuth(request);
  if (!user) {
    return NextResponse.json(
      { error: 'Unauthorized: Invalid or missing authentication credentials.' },
      { status: 401 }
    );
  }

  try {
    const usageDetails = await checkUserUsage(user.uid);
    return NextResponse.json({
      success: true,
      userId: user.uid,
      ...usageDetails,
    });
  } catch (error: any) {
    console.error('Error fetching usage metrics in API route:', error);
    return NextResponse.json(
      { error: error.message || 'Internal Server Error' },
      { status: 500 }
    );
  }
}

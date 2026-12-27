import { adminAuth } from '../firebase/adminApp';

export interface DecodedAuthUser {
  uid: string;
  email?: string;
  name?: string;
}

/**
 * Parses and verifies the Firebase ID token from the request's Authorization header.
 * Returns the decoded token containing user info, or null if invalid/missing.
 */
export async function verifyAuth(request: Request): Promise<DecodedAuthUser | null> {
  if (!adminAuth) {
    throw new Error('Firebase Admin Auth is not initialized.');
  }

  try {
    const authHeader = request.headers.get('Authorization');
    if (!authHeader || !authHeader.startsWith('Bearer ')) {
      return null;
    }

    const idToken = authHeader.split('Bearer ')[1]?.trim();
    if (!idToken) {
      return null;
    }

    const decodedToken = await adminAuth.verifyIdToken(idToken);
    return {
      uid: decodedToken.uid,
      email: decodedToken.email,
      name: decodedToken.name,
    };
  } catch (error) {
    console.error('Error verifying Firebase ID token in API route:', error);
    return null;
  }
}

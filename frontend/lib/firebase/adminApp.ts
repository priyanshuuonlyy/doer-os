import * as admin from 'firebase-admin';

// Initialize Firebase Admin SDK
const getAdminApp = () => {
  if (admin.apps.length > 0) {
    return admin.apps[0]!;
  }
  
  // If FIREBASE_SERVICE_ACCOUNT is available (e.g. in Vercel secrets), use it
  const serviceAccountVar = process.env.FIREBASE_SERVICE_ACCOUNT;
  if (serviceAccountVar) {
    try {
      const serviceAccount = JSON.parse(serviceAccountVar);
      return admin.initializeApp({
        credential: admin.credential.cert(serviceAccount),
      });
    } catch (e) {
      console.error("Failed to parse FIREBASE_SERVICE_ACCOUNT env var:", e);
    }
  }

  // Fallback to default credentials or environment-defined project ID
  return admin.initializeApp({
    projectId: process.env.FIREBASE_PROJECT_ID || 'doerweb',
  });
};

const adminApp = getAdminApp();
const adminDb = adminApp.firestore();
const adminAuth = adminApp.auth();

export { adminApp, adminDb, adminAuth };

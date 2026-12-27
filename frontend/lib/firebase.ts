import { initializeApp, getApps, getApp } from 'firebase/app';
import { getFirestore, doc, getDoc, setDoc, updateDoc, collection, query, orderBy, limit, getDocs, addDoc } from 'firebase/firestore';
import fs from 'fs';
import path from 'path';

// Helper to load env variables from root .env if not already loaded (useful when Next is running from frontend folder)
function loadEnv() {
  if (process.env.VITE_FIREBASE_API_KEY && process.env.GEMINI_API_KEY) {
    return;
  }
  try {
    const possiblePaths = [
      path.resolve(process.cwd(), '../.env'),
      path.resolve(process.cwd(), '.env'),
      path.resolve(process.cwd(), 'DOER_OS/.env'),
      path.resolve(process.cwd(), '../../.env'),
    ];
    for (const p of possiblePaths) {
      if (fs.existsSync(p)) {
        const content = fs.readFileSync(p, 'utf-8');
        content.split('\n').forEach((line) => {
          const match = line.match(/^\s*([\w.-]+)\s*=\s*(.*)?\s*$/);
          if (match) {
            const key = match[1];
            let value = match[2] || '';
            if (value.length > 0 && value.startsWith('"') && value.endsWith('"')) {
              value = value.substring(1, value.length - 1);
            }
            if (!process.env[key]) {
              process.env[key] = value;
            }
          }
        });
        break;
      }
    }
  } catch (err) {
    console.warn('Failed to load root .env file:', err);
  }
}

// Invoke env loading
loadEnv();

const firebaseConfig = {
  apiKey: process.env.VITE_FIREBASE_API_KEY || "mock-api-key",
  authDomain: process.env.VITE_FIREBASE_AUTH_DOMAIN,
  projectId: process.env.VITE_FIREBASE_PROJECT_ID || "doerweb",
  storageBucket: process.env.VITE_FIREBASE_STORAGE_BUCKET,
  messagingSenderId: process.env.VITE_FIREBASE_MESSAGING_SENDER_ID,
  appId: process.env.VITE_FIREBASE_APP_ID,
};

const app = getApps().length === 0 ? initializeApp(firebaseConfig) : getApp();
export const db = getFirestore(app);

export interface UserProfile {
  userId: string;
  name: string;
  explicitPreferences?: {
    actionStyle?: string;
    detailLevel?: string;
    language?: string;
    tone?: string;
  };
  createdAt?: string;
  lastUpdatedAt?: string;
}

export interface UserMemory {
  content: string;
  reflection: string;
  timestamp: string;
}

export async function getUserProfile(userId: string): Promise<UserProfile> {
  try {
    const docRef = doc(db, 'users', userId);
    const docSnap = await getDoc(docRef);
    if (docSnap.exists()) {
      return docSnap.data() as UserProfile;
    } else {
      const defaultProfile: UserProfile = {
        userId,
        name: 'Default User',
        explicitPreferences: {
          actionStyle: 'guided',
          detailLevel: 'balanced',
          language: 'english-india',
          tone: 'calm',
        },
        createdAt: new Date().toISOString(),
        lastUpdatedAt: new Date().toISOString(),
      };
      await setDoc(docRef, defaultProfile);
      return defaultProfile;
    }
  } catch (error) {
    console.error('Error fetching user profile from Firestore:', error);
    // Return local fallback to prevent total crash
    return {
      userId,
      name: 'Default User',
      explicitPreferences: {
        actionStyle: 'guided',
        detailLevel: 'balanced',
        language: 'english-india',
        tone: 'calm',
      },
    };
  }
}

export async function updateUserProfile(userId: string, updates: Partial<UserProfile>): Promise<void> {
  try {
    const docRef = doc(db, 'users', userId);
    await updateDoc(docRef, {
      ...updates,
      lastUpdatedAt: new Date().toISOString(),
    });
  } catch (error) {
    console.error('Error updating user profile in Firestore:', error);
  }
}

export async function getHistoricalContext(userId: string, limitCount = 5): Promise<UserMemory[]> {
  try {
    const memoriesRef = collection(db, 'users', userId, 'memories');
    const q = query(memoriesRef, orderBy('timestamp', 'desc'), limit(limitCount));
    const querySnapshot = await getDocs(q);
    const memories: UserMemory[] = [];
    querySnapshot.forEach((doc) => {
      memories.push(doc.data() as UserMemory);
    });
    return memories;
  } catch (error) {
    console.error('Error fetching historical memories from Firestore:', error);
    return [];
  }
}

export async function saveMemory(userId: string, content: string, reflection: string): Promise<void> {
  try {
    const memoriesRef = collection(db, 'users', userId, 'memories');
    await addDoc(memoriesRef, {
      content,
      reflection,
      timestamp: new Date().toISOString(),
    });
  } catch (error) {
    console.error('Error saving memory to Firestore:', error);
  }
}

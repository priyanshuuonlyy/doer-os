import { 
  collection, 
  doc, 
  getDoc, 
  getDocs, 
  setDoc, 
  addDoc, 
  updateDoc, 
  query, 
  where, 
  orderBy, 
  limit 
} from 'firebase/firestore';
import { db } from '../firebase/clientApp';

// Define TS Interfaces for the Collections
export interface UserProfile {
  uid: string;
  email: string;
  displayName?: string;
  photoURL?: string;
  createdAt: number;
  updatedAt: number;
  tier: 'free' | 'pro';
}

export interface UserSession {
  id: string;
  userId: string;
  userAgent: string;
  ipAddress: string;
  createdAt: number;
  lastActiveAt: number;
}

export interface ChatMessage {
  id: string;
  userId: string;
  sessionId: string;
  role: 'user' | 'assistant' | 'system';
  text: string;
  mode: 'chat' | 'research' | 'brainstorm';
  tokensUsed?: number;
  cost?: number;
  createdAt: number;
}

export interface Goal {
  id: string;
  userId: string;
  title: string;
  description: string;
  status: 'pending' | 'in_progress' | 'completed' | 'abandoned';
  progress: number; // 0 to 100
  targetDate: number;
  createdAt: number;
  updatedAt: number;
}

export interface Plan {
  id: string;
  userId: string;
  goalId?: string;
  title: string;
  description: string;
  status: 'pending' | 'approved' | 'completed' | 'cancelled';
  createdAt: number;
  updatedAt: number;
}

export interface Task {
  id: string;
  userId: string;
  planId: string;
  title: string;
  description: string;
  status: 'todo' | 'in_progress' | 'completed';
  createdAt: number;
  updatedAt: number;
}

export interface Outcome {
  id: string;
  userId: string;
  taskId: string;
  description: string;
  success: boolean;
  metrics?: Record<string, any>;
  createdAt: number;
}

export interface Reflection {
  id: string;
  userId: string;
  goalId?: string;
  outcomeId?: string;
  content: string;
  lessonsLearned: string[];
  createdAt: number;
}

export interface UserUsage {
  id: string; // Keyed as userId_YYYY_MM
  userId: string;
  year: number;
  month: number;
  runCount: number;
  tokenCount: number;
  costSum: number;
  lastRunAt: number;
}

export interface Subscription {
  userId: string;
  status: 'active' | 'canceled' | 'past_due' | 'unpaid';
  tier: 'free' | 'pro';
  currentPeriodStart: number;
  currentPeriodEnd: number;
  createdAt: number;
  updatedAt: number;
}

// Helper: Ensure client database is initialized
const getDb = () => {
  if (!db) {
    throw new Error('Firestore Client is not initialized.');
  }
  return db;
};

// --- Users Collection ---
export async function getUserProfile(userId: string): Promise<UserProfile | null> {
  const docRef = doc(getDb(), 'users', userId);
  const docSnap = await getDoc(docRef);
  return docSnap.exists() ? (docSnap.data() as UserProfile) : null;
}

export async function createUserProfile(userId: string, email: string, displayName = '', photoURL = ''): Promise<UserProfile> {
  const userProfile: UserProfile = {
    uid: userId,
    email,
    displayName,
    photoURL,
    createdAt: Date.now(),
    updatedAt: Date.now(),
    tier: 'free',
  };
  await setDoc(doc(getDb(), 'users', userId), userProfile);
  
  // Seed initial subscription
  await createInitialSubscription(userId);
  return userProfile;
}

export async function updateUserProfile(userId: string, updates: Partial<UserProfile>): Promise<void> {
  const docRef = doc(getDb(), 'users', userId);
  await updateDoc(docRef, {
    ...updates,
    updatedAt: Date.now()
  });
}

// --- Subscriptions Collection ---
export async function getSubscription(userId: string): Promise<Subscription | null> {
  const docRef = doc(getDb(), 'subscriptions', userId);
  const docSnap = await getDoc(docRef);
  return docSnap.exists() ? (docSnap.data() as Subscription) : null;
}

async function createInitialSubscription(userId: string): Promise<void> {
  const now = Date.now();
  const subscription: Subscription = {
    userId,
    status: 'active',
    tier: 'free',
    currentPeriodStart: now,
    currentPeriodEnd: now + 30 * 24 * 60 * 60 * 1000, // 30 Days Free
    createdAt: now,
    updatedAt: now,
  };
  await setDoc(doc(getDb(), 'subscriptions', userId), subscription);
}

// --- Sessions Collection ---
export async function createSession(userId: string, userAgent: string, ipAddress: string): Promise<UserSession> {
  const now = Date.now();
  const sessionRef = doc(collection(getDb(), 'sessions'));
  const session: UserSession = {
    id: sessionRef.id,
    userId,
    userAgent,
    ipAddress,
    createdAt: now,
    lastActiveAt: now,
  };
  await setDoc(sessionRef, session);
  return session;
}

export async function getSessions(userId: string): Promise<UserSession[]> {
  const q = query(
    collection(getDb(), 'sessions'),
    where('userId', '==', userId),
    orderBy('lastActiveAt', 'desc'),
    limit(5)
  );
  const querySnapshot = await getDocs(q);
  const sessions: UserSession[] = [];
  querySnapshot.forEach((doc) => {
    sessions.push(doc.data() as UserSession);
  });
  return sessions;
}

// --- Messages Collection ---
export async function createChatMessage(
  userId: string, 
  sessionId: string, 
  role: 'user' | 'assistant' | 'system', 
  text: string, 
  mode: 'chat' | 'research' | 'brainstorm',
  tokensUsed = 0,
  cost = 0
): Promise<ChatMessage> {
  const messageRef = doc(collection(getDb(), 'messages'));
  const message: ChatMessage = {
    id: messageRef.id,
    userId,
    sessionId,
    role,
    text,
    mode,
    tokensUsed,
    cost,
    createdAt: Date.now(),
  };
  await setDoc(messageRef, message);
  return message;
}

export async function getChatMessages(userId: string, sessionId: string): Promise<ChatMessage[]> {
  const q = query(
    collection(getDb(), 'messages'),
    where('userId', '==', userId),
    where('sessionId', '==', sessionId),
    orderBy('createdAt', 'asc')
  );
  const querySnapshot = await getDocs(q);
  const messages: ChatMessage[] = [];
  querySnapshot.forEach((doc) => {
    messages.push(doc.data() as ChatMessage);
  });
  return messages;
}

// --- Goals Collection ---
export async function createGoal(userId: string, title: string, description: string, targetDate: number): Promise<Goal> {
  const goalRef = doc(collection(getDb(), 'goals'));
  const goal: Goal = {
    id: goalRef.id,
    userId,
    title,
    description,
    status: 'pending',
    progress: 0,
    targetDate,
    createdAt: Date.now(),
    updatedAt: Date.now(),
  };
  await setDoc(goalRef, goal);
  return goal;
}

export async function getGoals(userId: string): Promise<Goal[]> {
  const q = query(
    collection(getDb(), 'goals'),
    where('userId', '==', userId),
    orderBy('createdAt', 'desc')
  );
  const querySnapshot = await getDocs(q);
  const goals: Goal[] = [];
  querySnapshot.forEach((doc) => {
    goals.push(doc.data() as Goal);
  });
  return goals;
}

export async function updateGoal(userId: string, goalId: string, updates: Partial<Goal>): Promise<void> {
  const docRef = doc(getDb(), 'goals', goalId);
  await updateDoc(docRef, {
    ...updates,
    updatedAt: Date.now(),
  });
}

// --- Plans Collection ---
export async function createPlan(userId: string, title: string, description: string, goalId?: string): Promise<Plan> {
  const planRef = doc(collection(getDb(), 'plans'));
  const plan: Plan = {
    id: planRef.id,
    userId,
    goalId,
    title,
    description,
    status: 'pending',
    createdAt: Date.now(),
    updatedAt: Date.now(),
  };
  await setDoc(planRef, plan);
  return plan;
}

export async function getPlans(userId: string): Promise<Plan[]> {
  const q = query(
    collection(getDb(), 'plans'),
    where('userId', '==', userId),
    orderBy('createdAt', 'desc')
  );
  const querySnapshot = await getDocs(q);
  const plans: Plan[] = [];
  querySnapshot.forEach((doc) => {
    plans.push(doc.data() as Plan);
  });
  return plans;
}

export async function updatePlan(userId: string, planId: string, updates: Partial<Plan>): Promise<void> {
  const docRef = doc(getDb(), 'plans', planId);
  await updateDoc(docRef, {
    ...updates,
    updatedAt: Date.now(),
  });
}

// --- Tasks Collection ---
export async function createTask(userId: string, planId: string, title: string, description: string): Promise<Task> {
  const taskRef = doc(collection(getDb(), 'tasks'));
  const task: Task = {
    id: taskRef.id,
    userId,
    planId,
    title,
    description,
    status: 'todo',
    createdAt: Date.now(),
    updatedAt: Date.now(),
  };
  await setDoc(taskRef, task);
  return task;
}

export async function getTasks(userId: string, planId: string): Promise<Task[]> {
  const q = query(
    collection(getDb(), 'tasks'),
    where('userId', '==', userId),
    where('planId', '==', planId),
    orderBy('createdAt', 'asc')
  );
  const querySnapshot = await getDocs(q);
  const tasks: Task[] = [];
  querySnapshot.forEach((doc) => {
    tasks.push(doc.data() as Task);
  });
  return tasks;
}

export async function updateTask(userId: string, taskId: string, updates: Partial<Task>): Promise<void> {
  const docRef = doc(getDb(), 'tasks', taskId);
  await updateDoc(docRef, {
    ...updates,
    updatedAt: Date.now(),
  });
}

// --- Outcomes Collection ---
export async function createOutcome(userId: string, taskId: string, description: string, success: boolean, metrics?: Record<string, any>): Promise<Outcome> {
  const outcomeRef = doc(collection(getDb(), 'outcomes'));
  const outcome: Outcome = {
    id: outcomeRef.id,
    userId,
    taskId,
    description,
    success,
    metrics,
    createdAt: Date.now(),
  };
  await setDoc(outcomeRef, outcome);
  return outcome;
}

export async function getOutcomes(userId: string): Promise<Outcome[]> {
  const q = query(
    collection(getDb(), 'outcomes'),
    where('userId', '==', userId),
    orderBy('createdAt', 'desc')
  );
  const querySnapshot = await getDocs(q);
  const outcomes: Outcome[] = [];
  querySnapshot.forEach((doc) => {
    outcomes.push(doc.data() as Outcome);
  });
  return outcomes;
}

// --- Reflections Collection ---
export async function createReflection(
  userId: string, 
  content: string, 
  lessonsLearned: string[], 
  goalId?: string, 
  outcomeId?: string
): Promise<Reflection> {
  const reflectionRef = doc(collection(getDb(), 'reflections'));
  const reflection: Reflection = {
    id: reflectionRef.id,
    userId,
    goalId,
    outcomeId,
    content,
    lessonsLearned,
    createdAt: Date.now(),
  };
  await setDoc(reflectionRef, reflection);
  return reflection;
}

export async function getReflections(userId: string): Promise<Reflection[]> {
  const q = query(
    collection(getDb(), 'reflections'),
    where('userId', '==', userId),
    orderBy('createdAt', 'desc')
  );
  const querySnapshot = await getDocs(q);
  const reflections: Reflection[] = [];
  querySnapshot.forEach((doc) => {
    reflections.push(doc.data() as Reflection);
  });
  return reflections;
}

// --- Usage Collection ---
export async function getUserUsage(userId: string, year: number, month: number): Promise<UserUsage | null> {
  const docId = `${userId}_${year}_${month}`;
  const docRef = doc(getDb(), 'usage', docId);
  const docSnap = await getDoc(docRef);
  return docSnap.exists() ? (docSnap.data() as UserUsage) : null;
}

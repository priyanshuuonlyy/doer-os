// Goal service helpers (client side)
import { addDoc, collection, doc, getDoc, getDocs, query, where, serverTimestamp, updateDoc } from "firebase/firestore";
import { db } from "../firebase/client";

export interface Goal {
  uid: string;
  title: string;
  description: string;
  status: "CREATED" | "PLANNED" | "ACTIVE" | "BLOCKED" | "COMPLETED" | "ARCHIVED";
  createdAt: any;
  updatedAt: any;
  planId?: string | null;
  deadline?: any;
  priority?: "LOW" | "MEDIUM" | "HIGH";
}

const goalsCol = (uid: string) => collection(db, "goals");

export async function createGoal(uid: string, title: string, description: string): Promise<string> {
  const goal: Omit<Goal, "createdAt" | "updatedAt" | "status"> = {
    uid,
    title,
    description,
    status: "CREATED",
    planId: null,
    deadline: null,
    priority: "MEDIUM",
  };
  const docRef = await addDoc(goalsCol(uid), {
    ...goal,
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  });
  return docRef.id;
}

export async function fetchGoals(uid: string): Promise<Goal[]> {
  const q = query(goalsCol(uid));
  const snap = await getDocs(q);
  const goals: Goal[] = [];
  snap.forEach((doc) => {
    goals.push({ ...(doc.data() as Omit<Goal, "createdAt" | "updatedAt">), createdAt: doc.get('createdAt'), updatedAt: doc.get('updatedAt'), uid: doc.get('uid'), planId: doc.get('planId'), deadline: doc.get('deadline'), priority: doc.get('priority') } as Goal);
  });
  return goals;
}

export async function updateGoalStatus(uid: string, goalId: string, status: Goal["status"]) {
  const ref = doc(db, "goals", goalId);
  await updateDoc(ref, { status, updatedAt: serverTimestamp() });
}

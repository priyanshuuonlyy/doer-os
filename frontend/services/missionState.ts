// Mission State client helpers
import { doc, getDoc, setDoc, updateDoc, serverTimestamp } from "firebase/firestore";
import { db } from "../firebase/client";

export interface MissionState {
  uid: string;
  activeGoalId: string | null;
  goals: string[];
  context: {
    recentIntents: Array<{ intentId: string; timestamp: any }>;
    availableTokens: number;
  };
  progressSummary: string;
  blockedReasons: string[];
  recentOutcomes: string[];
  metrics: {
    tasksCompleted: number;
    tasksFailed: number;
    totalExecutionTimeSec: number;
  };
  updatedAt: any;
}

const missionStateRef = (uid: string) => doc(db, "mission_state", uid);

/** Ensure a mission_state document exists; create with defaults if missing */
export async function initMissionState(uid: string): Promise<void> {
  const ref = missionStateRef(uid);
  const snap = await getDoc(ref);
  if (!snap.exists()) {
    const defaultState: MissionState = {
      uid,
      activeGoalId: null,
      goals: [],
      context: {
        recentIntents: [],
        availableTokens: 0,
      },
      progressSummary: "",
      blockedReasons: [],
      recentOutcomes: [],
      metrics: {
        tasksCompleted: 0,
        tasksFailed: 0,
        totalExecutionTimeSec: 0,
      },
      updatedAt: serverTimestamp(),
    };
    await setDoc(ref, defaultState);
  }
}

/** Update activeGoalId */
export async function setActiveGoal(uid: string, goalId: string | null): Promise<void> {
  await updateDoc(missionStateRef(uid), { activeGoalId: goalId, updatedAt: serverTimestamp() });
}

/** Add a new goal ID to the mission state */
export async function addGoalToMission(uid: string, goalId: string): Promise<void> {
  const ref = missionStateRef(uid);
  await updateDoc(ref, {
    goals: [...(await (await getDoc(ref)).data()?.goals ?? []), goalId],
    updatedAt: serverTimestamp(),
  });
}

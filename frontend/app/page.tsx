import React from "react";
import { useRouter } from "next/navigation";
import { useAuth } from "../context/AuthContext";
import OrbCanvas from "../components/orb/OrbCanvas";

export default function LandingPage() {
  const router = useRouter();
  const { user, loading, signInWithGoogle } = useAuth();

  const handleStartMission = async () => {
    if (!user) {
      await signInWithGoogle();
    }
    // After sign‑in, navigate to dashboard
    router.push("/dashboard");
  };

  return (
    <div className="relative min-h-screen bg-black flex items-center justify-center overflow-hidden">
      {/* ORB background */}
      <OrbCanvas />
      <div className="relative z-10 text-center text-white p-8 bg-black/60 rounded-lg backdrop-blur-sm">
        <h1 className="text-4xl font-bold mb-4">Doer OS</h1>
        <p className="mb-6">Turn intentions into completed outcomes. Meet ORB — your persistent AI companion.</p>
        <button
          onClick={handleStartMission}
          className="px-6 py-3 bg-gradient-to-r from-cyan-500 to-purple-600 rounded-full hover:scale-105 transition-transform"
          disabled={loading}
        >
          {user ? "Go to Dashboard" : "Start Mission (Google Sign‑In)"}
        </button>
      </div>
    </div>
  );
}

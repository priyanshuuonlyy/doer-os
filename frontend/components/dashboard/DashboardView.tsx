'use client';

import React, { useState, useEffect, useRef } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { 
  Terminal, Cpu, CheckCircle2, Circle, 
  Database, Zap, ArrowRight, Radio, RefreshCw, 
  Layers, HardDrive, ShieldCheck
} from 'lucide-react';
import CosmicCanvas from '../webgl/CosmicCanvas';

interface DashboardViewProps {
  onLogout: () => void;
}

export function DashboardView({ onLogout }: DashboardViewProps) {
  // Chat streaming state
  const [messages, setMessages] = useState([
    { role: 'system', text: 'DOER OS kernel successfully initialized. All telemetry bands nominal.' },
    { role: 'assistant', text: 'Greetings, Operator. I am ready. How shall we expand the digital frontier today?' }
  ]);
  const [inputValue, setInputValue] = useState('');
  const [isStreaming, setIsStreaming] = useState(false);
  
  // Execution rail state
  const [activeGoal, setActiveGoal] = useState('Create Interactive Cosmic Ecosystem');
  const [plans, setPlans] = useState([
    { id: 1, title: 'Analyze system constraints and memory buffers', status: 'completed' },
    { id: 2, title: 'Synthesize R3F materials and custom orb shaders', status: 'running' },
    { id: 3, title: 'Wire up reactive mouse tracking variables', status: 'pending' },
    { id: 4, title: 'Inject token HUD metrics and memory router logs', status: 'pending' }
  ]);
  
  // Memory router view state
  const [memories, setMemories] = useState([
    { key: 'usr_pref_theme', value: 'Cosmic Glassmorphic Dark', type: 'system' },
    { key: 'session_context', value: 'Next.js 15 UI overhaul', type: 'volatile' },
    { key: 'llm_binding', value: 'Claude-3.5-Sonnet-Core', type: 'persistent' },
    { key: 'orbital_coords', value: 'Lat 45.12N, Lon 12.35W', type: 'volatile' },
    { key: 'security_clearance', value: 'Level 5 (Operator)', type: 'system' }
  ]);
  const [selectedMemory, setSelectedMemory] = useState<any>(null);
  
  // HUD variables
  const [orbHovered, setOrbHovered] = useState(false);
  const [orbActive, setOrbActive] = useState(false);
  const [voiceActive, setVoiceActive] = useState(false);
  const [tokenBalance, setTokenBalance] = useState(852104);
  const [contextPercentage, setContextPercentage] = useState(72);
  const chatEndRef = useRef<HTMLDivElement>(null);

  // Auto-scroll chat
  useEffect(() => {
    chatEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages]);

  // Simulate Plan Execution (updates tasks automatically over time)
  useEffect(() => {
    const interval = setInterval(() => {
      setPlans(prevPlans => {
        const nextPlans = [...prevPlans];
        // Find running plan
        const runningIdx = nextPlans.findIndex(p => p.status === 'running');
        if (runningIdx !== -1) {
          // Complete it
          nextPlans[runningIdx].status = 'completed';
          // Start next
          if (runningIdx + 1 < nextPlans.length) {
            nextPlans[runningIdx + 1].status = 'running';
          }
        } else {
          // If all completed, reset for demo purposes
          const allCompleted = nextPlans.every(p => p.status === 'completed');
          if (allCompleted) {
            return nextPlans.map((p, idx) => ({
              ...p,
              status: idx === 0 ? 'running' : 'pending'
            }));
          }
        }
        return nextPlans;
      });
      // Deduct random tokens on plan progress
      setTokenBalance(prev => Math.max(prev - Math.floor(Math.random() * 800 + 400), 1000));
      setContextPercentage(prev => Math.min(prev + 1, 100));
    }, 9000);

    return () => clearInterval(interval);
  }, []);

  // Handle send message
  const handleSendMessage = (e: React.FormEvent) => {
    e.preventDefault();
    if (!inputValue.trim() || isStreaming) return;

    const userText = inputValue;
    setMessages(prev => [...prev, { role: 'user', text: userText }]);
    setInputValue('');
    setIsStreaming(true);
    setOrbActive(true);

    // Simulate Streaming assistant response
    setTimeout(() => {
      const responseText = `Autonomous sequence triggered for: "${userText}". Accessing memory logs, updating plans, and piping results down the stream. Matrix state recalculated successfully.`;
      let currentLength = 0;
      
      setMessages(prev => [...prev, { role: 'assistant', text: '' }]);

      const streamInterval = setInterval(() => {
        currentLength += Math.floor(Math.random() * 4) + 2;
        if (currentLength >= responseText.length) {
          clearInterval(streamInterval);
          setMessages(prev => {
            const updated = [...prev];
            updated[updated.length - 1].text = responseText;
            return updated;
          });
          setIsStreaming(false);
          setOrbActive(false);
          // Add input query as volatile memory
          const newMemoryKey = `usr_query_${Math.floor(Math.random() * 1000)}`;
          setMemories(prev => [
            { key: newMemoryKey, value: userText.length > 30 ? userText.substring(0, 30) + '...' : userText, type: 'volatile' },
            ...prev.slice(0, 5)
          ]);
        } else {
          setMessages(prev => {
            const updated = [...prev];
            updated[updated.length - 1].text = responseText.substring(0, currentLength);
            return updated;
          });
        }
      }, 30);
    }, 1000);
  };

  return (
    <div className="relative z-10 grid min-h-screen grid-rows-[auto_1fr] gap-4 p-4 lg:p-6">
      {/* 1. Header (Token HUD + Chrome) */}
      <header className="glass-panel rounded-[2rem] p-4 flex flex-col justify-between gap-4 md:flex-row md:items-center">
        {/* Logo and Status */}
        <div className="flex items-center gap-4">
          <div className="relative flex h-10 w-10 items-center justify-center rounded-xl bg-violet/20 border border-violet/40">
            <Cpu className="h-5 w-5 text-violet animate-pulse" />
          </div>
          <div>
            <div className="flex items-center gap-2">
              <span className="text-xs uppercase tracking-[0.3em] text-cyan text-glow-cyan font-bold">DOER OS</span>
              <span className="h-2 w-2 rounded-full bg-emerald-500 animate-ping" />
            </div>
            <h1 className="text-lg font-bold text-white tracking-wide">Cybernetic Control Stage</h1>
          </div>
        </div>

        {/* Token HUD Panel */}
        <div className="flex flex-wrap items-center gap-3 md:gap-6">
          {/* Token Counter */}
          <div className="flex items-center gap-2.5 rounded-full border border-cyan/15 bg-cyan/5 px-4 py-2">
            <Zap className="h-4 w-4 text-cyan animate-pulse" />
            <div>
              <p className="text-[10px] uppercase tracking-wider text-cyan/70">Remaining Balance</p>
              <p className="text-xs font-mono font-bold text-white">
                {tokenBalance.toLocaleString()} <span className="text-[9px] text-cyan font-normal">TOKENS</span>
              </p>
            </div>
          </div>

          {/* Context Window */}
          <div className="flex items-center gap-2.5 rounded-full border border-violet/15 bg-violet/5 px-4 py-2">
            <Layers className="h-4 w-4 text-violet" />
            <div>
              <p className="text-[10px] uppercase tracking-wider text-violet/70">Context Buffer</p>
              <p className="text-xs font-mono font-bold text-white">
                {contextPercentage}% <span className="text-[9px] text-slate-400">({(contextPercentage * 1.28).toFixed(0)}k/128k)</span>
              </p>
            </div>
          </div>

          {/* Engine Signature */}
          <div className="hidden lg:flex items-center gap-2.5 rounded-full border border-white/5 bg-white/5 px-4 py-2">
            <ShieldCheck className="h-4 w-4 text-emerald-400" />
            <div>
              <p className="text-[10px] uppercase tracking-wider text-slate-400">AI Core Model</p>
              <p className="text-xs font-mono font-bold text-slate-200">Claude-3.5-Sonnet</p>
            </div>
          </div>

          <button 
            onClick={onLogout}
            className="rounded-full border border-magenta/20 bg-magenta/10 hover:bg-magenta/20 text-magenta hover:text-white px-4 py-2 text-xs font-bold uppercase tracking-wider transition-all duration-300"
          >
            DISCONNECT
          </button>
        </div>
      </header>

      {/* 2. Main Stage Workspace */}
      <div className="grid gap-4 xl:grid-cols-[380px_1fr_360px]">
        
        {/* COLUMN A: MEMORY ROUTER & STREAMING CHAT WORKSPACE */}
        <section className="flex flex-col gap-4">
          
          {/* Memory Router Card */}
          <article className="glass-panel rounded-[2rem] p-5 flex flex-col gap-3">
            <div className="flex items-center justify-between border-b border-white/10 pb-3">
              <div className="flex items-center gap-2">
                <Database className="h-4 w-4 text-violet" />
                <h3 className="text-sm font-semibold uppercase tracking-wider text-slate-200">Memory Router</h3>
              </div>
              <span className="text-[10px] font-mono bg-violet/20 border border-violet/30 px-2 py-0.5 rounded text-violet font-semibold uppercase">
                Active Cells
              </span>
            </div>

            <p className="text-xs text-slate-400 leading-relaxed">
              Dynamically maps incoming intent to long-term database knowledge or transient local variables.
            </p>

            <div className="space-y-2 mt-2">
              {memories.map((mem) => (
                <button
                  key={mem.key}
                  onClick={() => setSelectedMemory(mem)}
                  className={`w-full flex items-center justify-between p-2 rounded-lg border text-left text-xs font-mono transition-all duration-200 ${
                    selectedMemory?.key === mem.key 
                      ? 'border-cyan/50 bg-cyan/10 text-cyan' 
                      : 'border-white/5 bg-white/5 hover:bg-white/10 text-slate-300'
                  }`}
                >
                  <span className="truncate max-w-[150px] font-bold">{mem.key}</span>
                  <span className={`text-[9px] px-1.5 py-0.5 rounded ${
                    mem.type === 'system' 
                      ? 'bg-red-500/10 text-red-400 border border-red-500/20' 
                      : mem.type === 'persistent' 
                        ? 'bg-purple-500/10 text-purple-400 border border-purple-500/20'
                        : 'bg-blue-500/10 text-blue-400 border border-blue-500/20'
                  }`}>
                    {mem.type}
                  </span>
                </button>
              ))}
            </div>

            {/* Selected Memory Inspector Panel */}
            <AnimatePresence mode="wait">
              {selectedMemory && (
                <motion.div 
                  initial={{ opacity: 0, height: 0 }}
                  animate={{ opacity: 1, height: 'auto' }}
                  exit={{ opacity: 0, height: 0 }}
                  className="bg-slate-950/80 border border-white/10 rounded-xl p-3 text-xs font-mono text-slate-300 space-y-1.5"
                >
                  <div className="flex justify-between text-[10px] text-slate-500 uppercase">
                    <span>Memory Cell Details</span>
                    <button onClick={() => setSelectedMemory(null)} className="hover:text-white">✕ Close</button>
                  </div>
                  <p className="text-[11px]"><span className="text-cyan">Key:</span> {selectedMemory.key}</p>
                  <p className="text-[11px]"><span className="text-magenta">Val:</span> {selectedMemory.value}</p>
                  <p className="text-[11px]"><span className="text-slate-400">Sync:</span> Automated (Zustand State Mesh)</p>
                </motion.div>
              )}
            </AnimatePresence>
          </article>

          {/* Streaming Chat Card */}
          <article className="glass-panel rounded-[2rem] p-5 flex-1 flex flex-col min-h-[380px]">
            <div className="flex items-center justify-between border-b border-white/10 pb-3 mb-3">
              <div className="flex items-center gap-2">
                <Terminal className="h-4 w-4 text-cyan" />
                <h3 className="text-sm font-semibold uppercase tracking-wider text-slate-200">Streaming Workspace</h3>
              </div>
              <span className="flex items-center gap-1.5 text-[10px] font-mono text-cyan">
                <Radio className="h-3 w-3 animate-pulse text-cyan" />
                LOG STREAM
              </span>
            </div>

            {/* Logs Area */}
            <div className="flex-1 overflow-y-auto space-y-3.5 pr-2 max-h-[350px] lg:max-h-[none]">
              {messages.map((msg, index) => (
                <div 
                  key={index}
                  className={`p-3.5 rounded-2xl border text-xs leading-relaxed font-mono ${
                    msg.role === 'system'
                      ? 'bg-violet/5 border-violet/10 text-violet'
                      : msg.role === 'user'
                        ? 'bg-cyan/5 border-cyan/15 text-cyan ml-6'
                        : 'bg-slate-950/70 border-white/5 text-slate-200 mr-6'
                  }`}
                >
                  <div className="text-[9px] uppercase tracking-widest text-slate-500 mb-1">
                    {msg.role === 'system' ? 'KERNEL' : msg.role === 'user' ? 'OPERATOR' : 'DOER_CORE'}
                  </div>
                  {msg.text}
                </div>
              ))}
              {isStreaming && (
                <div className="flex items-center gap-2 text-xs font-mono text-cyan p-2 animate-pulse">
                  <RefreshCw className="h-3.5 w-3.5 animate-spin" />
                  <span>Synthesizing cosmic response...</span>
                </div>
              )}
              <div ref={chatEndRef} />
            </div>

            {/* Input form */}
            <form onSubmit={handleSendMessage} className="mt-4 flex gap-2">
              <input
                type="text"
                value={inputValue}
                onChange={(e) => setInputValue(e.target.value)}
                placeholder="Stream query command or inject plan..."
                className="flex-1 bg-slate-950/80 border border-white/10 focus:border-cyan/50 text-xs text-white rounded-xl px-4 py-3 focus:outline-none focus:ring-1 focus:ring-cyan/30 transition-all font-mono"
              />
              <button
                type="submit"
                className="bg-cyan hover:bg-cyan-400 text-slate-950 p-3 rounded-xl transition-all duration-200 hover:scale-105 active:scale-95"
              >
                <ArrowRight className="h-4 w-4" />
              </button>
            </form>
          </article>

        </section>

        {/* COLUMN B: CENTRAL ORB HUD (GLOWING ORB CENTERPIECE) */}
        <section className="glass-panel rounded-[2rem] p-6 relative flex flex-col justify-between overflow-hidden min-h-[450px]">
          {/* Overlay Grid lines for HUD aesthetics */}
          <div className="absolute inset-0 bg-[linear-gradient(rgba(255,255,255,0.01)_1px,transparent_1px),linear-gradient(90deg,rgba(255,255,255,0.01)_1px,transparent_1px)] bg-[size:32px_32px] pointer-events-none" />

          {/* HUD Top metrics */}
          <div className="relative z-10 flex justify-between items-start">
            <div>
              <p className="text-[10px] uppercase tracking-[0.25em] text-cyan text-glow-cyan font-bold">Orb Status Matrix</p>
              <h2 className="text-xl font-black text-white mt-1">REACTIVE CORE</h2>
            </div>
            <div className="text-right text-xs font-mono text-slate-400 bg-slate-950/80 border border-white/10 rounded-lg p-2">
              <div>ORB_POWER: 98.4%</div>
              <div>THRUPUT: 4.8 GB/s</div>
            </div>
          </div>

          {/* Central 3D Canvas wrapper */}
          <div 
            className="absolute inset-0 m-auto h-[320px] w-[320px] flex items-center justify-center"
            onMouseEnter={() => setOrbHovered(true)}
            onMouseLeave={() => setOrbHovered(false)}
          >
            {/* Holographic Target Overlays */}
            <div className="absolute h-[280px] w-[280px] rounded-full border border-dashed border-cyan/20 animate-orbit-slow pointer-events-none" />
            <div className="absolute h-[240px] w-[240px] rounded-full border border-dotted border-magenta/20 animate-orbit-reverse pointer-events-none" />
            <div className="absolute h-[180px] w-[180px] rounded-full border border-violet/30 pointer-events-none" />
            
            {/* The actual dynamic 3D Orb */}
            <div className="h-[220px] w-[220px] relative pointer-events-auto">
              <CosmicCanvas isHovered={orbHovered || voiceActive} isActive={orbActive} />
            </div>
          </div>

          {/* HUD Bottom Controls / Actions */}
          <div className="relative z-10 flex flex-col items-center gap-4 mt-auto">
            {/* Scanning Laser Line Effect */}
            <div className="w-full h-0.5 bg-gradient-to-r from-transparent via-cyan to-transparent animate-pulse-slow opacity-60" />

            <div className="flex gap-4">
              <button
                onClick={() => setVoiceActive(!voiceActive)}
                className={`flex items-center gap-2 rounded-full border px-5 py-2.5 text-xs font-semibold uppercase tracking-wider transition-all duration-300 hover:scale-105 active:scale-95 ${
                  voiceActive 
                    ? 'border-cyan bg-cyan/10 text-cyan text-glow-cyan shadow-neonCyan' 
                    : 'border-white/15 bg-white/5 text-slate-300 hover:bg-white/10'
                }`}
              >
                <Radio className={`h-4 w-4 ${voiceActive ? 'animate-bounce' : ''}`} />
                <span>{voiceActive ? 'Voice Core Active' : 'Enable Voice HUD'}</span>
              </button>

              <button
                onClick={() => {
                  setOrbActive(true);
                  setTimeout(() => setOrbActive(false), 2000);
                }}
                className="flex items-center gap-2 rounded-full border border-magenta/30 bg-magenta/5 text-magenta hover:bg-magenta/20 hover:text-white px-5 py-2.5 text-xs font-semibold uppercase tracking-wider transition-all duration-300 hover:scale-105 active:scale-95"
              >
                <Zap className="h-4 w-4" />
                <span>Pulse Pulse</span>
              </button>
            </div>

            <p className="text-[10px] tracking-widest text-slate-500 uppercase text-center">
              * Hover over the central system core to agitate magnetic field distortions.
            </p>
          </div>
        </section>

        {/* COLUMN C: GOALS, PLANS, & TASKS EXECUTION RAIL */}
        <section className="glass-panel rounded-[2rem] p-5 flex flex-col gap-4">
          <div className="flex items-center justify-between border-b border-white/10 pb-3">
            <div className="flex items-center gap-2">
              <Layers className="h-4 w-4 text-magenta" />
              <h3 className="text-sm font-semibold uppercase tracking-wider text-slate-200">Execution Rail</h3>
            </div>
            <span className="text-[10px] font-mono bg-magenta/20 border border-magenta/30 px-2 py-0.5 rounded text-magenta font-semibold uppercase animate-pulse">
              RUNNING
            </span>
          </div>

          {/* Active Goal */}
          <div className="rounded-2xl border border-magenta/15 bg-magenta/5 p-4 space-y-2">
            <div className="text-[10px] font-bold text-magenta uppercase tracking-widest">Active Mission Goal</div>
            <div className="text-sm font-bold text-white flex items-center gap-2">
              <Circle className="h-3.5 w-3.5 fill-magenta text-magenta animate-ping" />
              {activeGoal}
            </div>
            <div className="w-full bg-white/10 rounded-full h-1.5 mt-2 overflow-hidden">
              <div 
                className="bg-gradient-to-r from-magenta to-violet h-full transition-all duration-500" 
                style={{ width: `${(plans.filter(p => p.status === 'completed').length / plans.length) * 100}%` }}
              />
            </div>
          </div>

          {/* Plan Sequencer list */}
          <div className="flex-1 flex flex-col gap-3">
            <div className="text-xs uppercase tracking-wider font-semibold text-slate-400">Plan Orchestrator steps</div>
            
            <div className="space-y-3 flex-1 overflow-y-auto max-h-[380px] pr-1">
              {plans.map((plan, idx) => (
                <div 
                  key={plan.id}
                  className={`p-3.5 rounded-xl border text-xs transition-all duration-300 ${
                    plan.status === 'completed'
                      ? 'border-slate-800 bg-slate-950/40 text-slate-400'
                      : plan.status === 'running'
                        ? 'border-magenta/40 bg-magenta/5 text-white shadow-neonMagenta'
                        : 'border-white/5 bg-white/5 text-slate-500'
                  }`}
                >
                  <div className="flex justify-between items-center gap-2">
                    <span className="font-mono text-[9px] uppercase">Step {idx + 1} of {plans.length}</span>
                    <span className={`text-[9px] px-1.5 py-0.5 rounded font-mono font-bold ${
                      plan.status === 'completed' 
                        ? 'text-slate-500 bg-slate-900 border border-slate-800' 
                        : plan.status === 'running'
                          ? 'text-magenta bg-magenta/10 border border-magenta/20 animate-pulse'
                          : 'text-slate-600'
                    }`}>
                      {plan.status.toUpperCase()}
                    </span>
                  </div>
                  
                  <div className="flex items-start gap-2.5 mt-2 font-medium">
                    {plan.status === 'completed' ? (
                      <CheckCircle2 className="h-4.5 w-4.5 text-slate-500 shrink-0 mt-0.5" />
                    ) : plan.status === 'running' ? (
                      <div className="h-4 w-4 flex items-center justify-center shrink-0 mt-0.5">
                        <RefreshCw className="h-4 w-4 text-magenta animate-spin" />
                      </div>
                    ) : (
                      <Circle className="h-4.5 w-4.5 text-slate-700 shrink-0 mt-0.5" />
                    )}
                    <span>{plan.title}</span>
                  </div>
                </div>
              ))}
            </div>
          </div>

          {/* Quick HUD Diagnostics */}
          <div className="border-t border-white/10 pt-3 flex items-center justify-between text-[11px] font-mono text-slate-400">
            <span className="flex items-center gap-1.5">
              <HardDrive className="h-3.5 w-3.5 text-slate-500" />
              SYS_TEMP: 38°C
            </span>
            <span className="text-glow-cyan text-cyan">OK // SECURE</span>
          </div>
        </section>

      </div>
    </div>
  );
}

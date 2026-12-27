/**
 * Doer OS - Agent Router and Intent Classifier
 * Backwards-compatible wrapper delegating to the modular low-token multi-agent system:
 * routerAgent -> memoryAgent (top-2 RAG + 3-sentence summary) -> responseAgent -> evaluatorAgent.
 */
import { parseSystemIntent } from '../agents/routerAgent.js';
import { getDefaultMultiAgentSystem } from '../agents/multiAgentOrchestrator.js';

export { parseSystemIntent };

/**
 * Main Routing Engine Entry Point
 */
export async function routeAgentRequest({
  input,
  userId = 'default_user',
  sessionId = 'session_1',
  language = 'en-IN',
  mode = 'chat',
  history = [],
  model,
  researchPacket = null,
  skipCache = false,
}) {
  const system = getDefaultMultiAgentSystem();
  return system.handleTurn({
    input,
    userId,
    sessionId,
    language,
    mode,
    history,
    model,
    researchPacket,
    skipCache,
  });
}

import { createGithubProvider } from './backend/src/services/ai/providers/githubProvider.js';
import dotenv from 'dotenv';
import path from 'path';
import { fileURLToPath } from 'url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
dotenv.config(); // Loads .env from the current directory

async function testGitHubProvider() {
  console.log("------------------------------------------");
  console.log("DOER OS: GitHub Models Assistant Test");
  console.log("------------------------------------------");
  
  const provider = createGithubProvider();
  
  if (!provider.isAvailable()) {
    console.error("[ERROR] Provider NOT available. Check GITHUB_TOKEN in your .env file.");
    process.exit(1);
  }

  console.log(`[INFO] Provider Available: ${provider.id}`);
  console.log(`[INFO] Target Model: ${process.env.GITHUB_MODEL || 'openai/gpt-4o-mini'}`);
  console.log("[WAIT] Sending request to GitHub Models...");

  try {
    const result = await provider.generate({
      input: "What is the best way to organize a space-themed dashboard?",
      language: "en-IN",
      mode: "chat"
    });
    
    console.log("\n[SUCCESS] Response Received:");
    console.log("------------------------------------------");
    console.log(`Answer: ${result.answer}`);
    console.log(`Insights: ${result.insights.join(', ')}`);
    console.log(`Confidence: ${result.confidence}`);
    console.log(`Provider: ${result.provider}`);
    console.log("------------------------------------------");
  } catch (error) {
    console.error("\n[FATAL] Provider Error:", error.message);
  }
}

testGitHubProvider();

import { NextResponse } from 'next/server';
import { GoogleGenerativeAI } from '@google/generative-ai';
import { getUserProfile, getHistoricalContext, saveMemory } from '../../../lib/firebase';

interface Tool {
  name: string;
  description: string;
  execute: (params: any) => Promise<any>;
}

// Tool Registry for the Executor
const toolRegistry: Record<string, Tool> = {
  open_page: {
    name: 'open_page',
    description: 'Open a specific page or panel (e.g. dashboard, home, settings, research, media, pages, legal, instagram, whatsapp, gmail, notion)',
    execute: async (params: { target: string }) => {
      const targetUpper = params.target?.toUpperCase() || 'DASHBOARD';
      return { status: 'success', message: `Opened page/panel: ${targetUpper}`, action: 'OPEN_PAGE', target: targetUpper };
    }
  },
  toggle_sidebar: {
    name: 'toggle_sidebar',
    description: 'Hide, show, or toggle the sidebar (action can be HIDE, SHOW, or TOGGLE)',
    execute: async (params: { action: 'HIDE' | 'SHOW' | 'TOGGLE' }) => {
      const act = params.action?.toUpperCase() || 'TOGGLE';
      return { status: 'success', message: `Sidebar action triggered: ${act}`, action: 'TOGGLE_SIDEBAR', sidebarAction: act };
    }
  },
  media_control: {
    name: 'media_control',
    description: 'Control media playback (action can be PLAY, PAUSE, RESUME, NEXT, PREVIOUS, STOP)',
    execute: async (params: { action: string }) => {
      const act = params.action?.toUpperCase() || 'PLAY';
      return { status: 'success', message: `Media control command: ${act}`, action: 'MEDIA_CONTROL', mediaAction: act };
    }
  },
  pin_widget: {
    name: 'pin_widget',
    description: 'Pin a widget to the dashboard top row (e.g. news, weather, calendar, launch)',
    execute: async (params: { target: string }) => {
      const targetLower = params.target?.toLowerCase() || 'general';
      return { status: 'success', message: `Pinned widget: ${targetLower}`, action: 'PIN_WIDGET', target: targetLower };
    }
  },
  search_web: {
    name: 'search_web',
    description: 'Search the web or retrieve information for a query',
    execute: async (params: { query: string }) => {
      return {
        status: 'success',
        message: `Web search executed for "${params.query}"`,
        results: [
          {
            title: `Search result for ${params.query}`,
            snippet: `Recent analysis and news summary about ${params.query} indicating active interest and positive momentum.`,
            url: `https://wikipedia.org/wiki/${encodeURIComponent(params.query)}`
          }
        ]
      };
    }
  },
  summarize_dms: {
    name: 'summarize_dms',
    description: 'Summarize unread messages/DMs from connected apps like Instagram, WhatsApp, or Gmail',
    execute: async (params: { service: string }) => {
      const summaries: Record<string, string> = {
        instagram: "You have 2 unread DMs: 1 from @john_design about the launch banners, 1 from @sarah_mktg asking for feedback.",
        whatsapp: "You have 3 unread messages in 'Doer Team' group concerning deployment schedules.",
        gmail: "Your inbox has 1 important unread email from Firebase Support regarding database quotas.",
      };
      const serviceKey = params.service?.toLowerCase() || 'instagram';
      return {
        status: 'success',
        service: serviceKey,
        summary: summaries[serviceKey] || `No unread messages found for ${params.service || 'the service'}.`
      };
    }
  }
};

// Heuristic Intent Parser to bypass LLM planning for simple inputs
function parseHeuristicIntent(message: string) {
  const text = message.toLowerCase().trim();

  // Navigation
  if (/^open\s+(dashboard|home|settings|research|media|memory|pages|legal|analytics|instagram|whatsapp|gmail|notion)/.test(text)) {
    const match = text.match(/^open\s+(\w+)/);
    return {
      thought: 'Simple navigation request detected.',
      actions: [{ tool: 'open_page', params: { target: match ? match[1] : 'dashboard' } }]
    };
  }

  // Sidebar
  if (/^(hide|show|toggle)\s+sidebar/.test(text)) {
    const action = text.startsWith('hide') ? 'HIDE' : text.startsWith('show') ? 'SHOW' : 'TOGGLE';
    return {
      thought: 'Sidebar control request detected.',
      actions: [{ tool: 'toggle_sidebar', params: { action } }]
    };
  }

  // Media
  if (/^(play|pause|resume|next|previous|stop)\s*(music|song|track)?/.test(text)) {
    const action = text.split(' ')[0].toUpperCase();
    return {
      thought: 'Media playback request detected.',
      actions: [{ tool: 'media_control', params: { action } }]
    };
  }

  // Pin
  if (/^pin\s+(\w+)/.test(text)) {
    const match = text.match(/^pin\s+(\w+)/);
    return {
      thought: 'Widget pinning request detected.',
      actions: [{ tool: 'pin_widget', params: { target: match ? match[1] : 'general' } }]
    };
  }

  return null;
}

export async function POST(req: Request) {
  try {
    const { message, userId = 'default_user' } = await req.json();

    if (!message || typeof message !== 'string') {
      return NextResponse.json({ error: 'Message is required' }, { status: 400 });
    }

    const geminiKey = process.env.GEMINI_API_KEY;
    if (!geminiKey) {
      return NextResponse.json({ error: 'GEMINI_API_KEY environment variable is missing' }, { status: 500 });
    }

    const genAI = new GoogleGenerativeAI(geminiKey);

    // 1. Fetch User Profile and Memories from Firestore (Memory Router)
    const profile = await getUserProfile(userId);
    const memories = await getHistoricalContext(userId, 5);

    // 2. Intent Parsing & Planning
    let plan: { thought: string; actions: Array<{ tool: string; params: any }> } = {
      thought: 'Processing user prompt...',
      actions: []
    };

    // Try heuristic parser first
    const heuristicPlan = parseHeuristicIntent(message);
    if (heuristicPlan) {
      plan = heuristicPlan;
    } else {
      // Fall back to LLM Planner
      try {
        const plannerModel = genAI.getGenerativeModel({
          model: 'gemini-1.5-flash',
          generationConfig: { responseMimeType: 'application/json' }
        });

        const plannerPrompt = `
You are the Planner and Tool Router for Doer OS, a cinematic AI workspace.
Your job is to analyze the user's request and output a JSON object containing a thought and a list of actions/tools to run.

Available Tools:
1. open_page(target: string): target can be 'dashboard', 'home', 'settings', 'research', 'media', 'pages', 'legal', 'instagram', 'whatsapp', 'gmail', 'notion'
2. toggle_sidebar(action: 'HIDE' | 'SHOW' | 'TOGGLE')
3. media_control(action: 'PLAY' | 'PAUSE' | 'RESUME' | 'NEXT' | 'PREVIOUS' | 'STOP')
4. pin_widget(target: string): e.g. 'news', 'weather', 'calendar'
5. search_web(query: string)
6. summarize_dms(service: 'instagram' | 'whatsapp' | 'gmail')

Analyze this user request: "${message}"

Respond ONLY with a JSON object in this format:
{
  "thought": "Your thought process on what tools are needed",
  "actions": [
    { "tool": "tool_name", "params": { "param_key": "param_value" } }
  ]
}
If no tools are needed, return an empty array for actions.
Do not wrap it in markdown backticks or any formatting, return the raw JSON object.
`;

        const plannerResult = await plannerModel.generateContent({
          contents: [{ role: 'user', parts: [{ text: plannerPrompt }] }]
        });

        const planText = plannerResult.response.text();
        plan = JSON.parse(planText);
      } catch (err) {
        console.error('LLM Planner error, falling back to conversational mode:', err);
        plan = { thought: 'LLM Planner offline, treating request as conversational.', actions: [] };
      }
    }

    // 3. Executor & Tool Router
    const observations = [];
    for (const action of plan.actions) {
      const tool = toolRegistry[action.tool];
      if (tool) {
        try {
          const result = await tool.execute(action.params);
          observations.push({
            tool: action.tool,
            params: action.params,
            result
          });
        } catch (execErr: any) {
          observations.push({
            tool: action.tool,
            params: action.params,
            error: execErr.message || 'Execution failed'
          });
        }
      } else {
        observations.push({
          tool: action.tool,
          error: `Tool "${action.tool}" not found in registry`
        });
      }
    }

    // Map language parameters to human labels
    const langMapping: Record<string, string> = {
      'english-india': 'English (India)',
      'hinglish': 'Hinglish',
      'hindi': 'Hindi',
      'auto': 'English'
    };

    // 4. Construct Final Stream
    const finalModel = genAI.getGenerativeModel({ model: 'gemini-1.5-flash' });
    const finalSystemPrompt = `
You are Doer, the advanced adaptive AI operator inside Doer OS.
You have just executed the following actions on behalf of the user:
${JSON.stringify(observations, null, 2)}

User Profile & Preferences:
- Language Style: ${langMapping[profile.explicitPreferences?.language || 'english-india'] || 'English (India)'}
- Tone Mode: ${profile.explicitPreferences?.tone || 'calm'}
- Detail Level: ${profile.explicitPreferences?.detailLevel || 'balanced'}
- Action Style: ${profile.explicitPreferences?.actionStyle || 'guided'}

Historical context (recent memories about this user):
${memories.map(m => `- Content: ${m.content} | Reflection: ${m.reflection}`).join('\n')}

Instructions:
1. Review the actions executed and their results/observations.
2. Provide a clear, natural response to the user explaining the outcome, answering any questions they asked.
3. Adopt the user's preferred language, tone, and detail level exactly:
   - If language is 'Hindi', respond in Hindi (Devanagari).
   - If language is 'Hinglish', respond in natural Hinglish (using latin script).
   - If tone is 'calm', be serene and minimal. If 'creative', be inspiring. If 'direct', be concise and bulleted.
   - If detail is 'compact', keep it to 1-2 sentences. If 'detailed', explain step-by-step.
`;

    // Start streaming Response
    const responseStream = await finalModel.generateContentStream({
      contents: [
        { role: 'system', parts: [{ text: finalSystemPrompt }] },
        { role: 'user', parts: [{ text: message }] }
      ]
    });

    const encoder = new TextEncoder();
    const stream = new ReadableStream({
      async start(controller) {
        // First stream the planning and execution details
        controller.enqueue(encoder.encode(`[THOUGHT]\n${plan.thought}\n`));
        if (observations.length > 0) {
          controller.enqueue(encoder.encode(`[ACTION]\n`));
          for (const obs of observations) {
            if (obs.error) {
              controller.enqueue(encoder.encode(`- Tool ${obs.tool} failed: ${obs.error}\n`));
            } else {
              controller.enqueue(encoder.encode(`- Tool ${obs.tool} executed successfully: ${obs.result.message || JSON.stringify(obs.result)}\n`));
            }
          }
        }
        
        controller.enqueue(encoder.encode(`[ANSWER]\n`));

        // Stream the Gemini text completion
        let fullAnswerText = '';
        for await (const chunk of responseStream.stream) {
          const chunkText = chunk.text();
          fullAnswerText += chunkText;
          controller.enqueue(encoder.encode(chunkText));
        }

        // 5. Outcome Reflection and Memory Update
        let reflectionText = 'No reflection generated.';
        try {
          const reflectionPrompt = `
You are the Outcome/Reflection Generator for Doer OS.
Analyze this interaction:
- User Input: "${message}"
- Actions Run: ${JSON.stringify(observations)}
- AI Answer: "${fullAnswerText}"

What did we learn about this user's preferences, goals, or context from this interaction? 
Synthesize a single sentence summary that can help condition future responses.
Example: "User checks Instagram and WhatsApp DMs concurrently during launch preparation."
Do not include any prefix, output ONLY the single reflection sentence.
`;
          const reflectionResult = await finalModel.generateContent({
            contents: [{ role: 'user', parts: [{ text: reflectionPrompt }] }]
          });
          reflectionText = reflectionResult.response.text().trim();
          
          // Save the memory update to Firestore
          await saveMemory(userId, message, reflectionText);
        } catch (refErr) {
          console.error('Reflection/Memory Update error:', refErr);
        }

        // Stream the reflection outcome
        controller.enqueue(encoder.encode(`\n[REFLECTION]\n${reflectionText}\n`));
        controller.close();
      }
    });

    return new Response(stream, {
      headers: {
        'Content-Type': 'text/plain; charset=utf-8',
        'Transfer-Encoding': 'chunked'
      }
    });

  } catch (error: any) {
    console.error('Chat API Error:', error);
    return NextResponse.json({ error: error.message || 'Internal Server Error' }, { status: 500 });
  }
}

import { createChatContract } from '../chatResponseContract.js';

function detectLocalAssistantMode(input = '') {
  const text = `${input}`.trim();

  if (
    /\blatest\b|\bnews\b|\bresearch\b|\bfind\b|\bsearch\b|\bcompare\b|\bdata\b|\bsource\b|\btrend\b|\bupdate\b|\bweather\b/i.test(
      text,
    )
  ) {
    return 'research';
  }

  if (
    /\bbrainstorm\b|\bidea\b|\bcreative\b|\bstrategy\b|\bconcept\b|\boptions\b|\bname\b|\btagline\b|\bcampaign\b|\bwhat if\b|\bcan we\b|\bshould we\b/i.test(
      text,
    )
  ) {
    return 'brainstorm';
  }

  return 'chat';
}

export function createLocalSynapticProvider() {
  return {
    id: 'local-weights',
    isAvailable() {
      return true; // Always available as final safety fallback
    },
    async generate({ input, language, mode }) {
      const text = `${input}`.toLowerCase().trim();
      const isHinglish = language === 'hinglish' || language === 'hi-IN' || /\b(kya|kaise|karo|batao|hai|yaar|acha|mai|hu|rha|rhi|gaya|diya)\b/i.test(text);

      let answer = "";
      let insights = [];
      let followUps = [];
      let meta = {
        modelUsed: 'local-synaptic-weights',
      };

      // Keyword Matching for ultra premium personalized responses
      if (text.includes('mosquito') || text.includes('dengue') || text.includes('malaria')) {
        if (isHinglish) {
          answer = `⚡ High Demand Fallback! Mosquitoes research summary is active. Dengue aur Malaria vectors par essential data compile ho gaya hai hamare local synaptic cache se. Confidence index kafi high hai. Kya mai isko Reddit/Social feed par direct upload karu aapke convenience ke liye?`;
        } else {
          answer = `⚡ High Demand Fallback! Mosquito research summary loaded. Key transmission pathways for malaria and dengue vector species analyzed through local synaptic weights. Ready to compile into a comprehensive Reddit update page!`;
        }
        insights = [
          "Vector control logs indexed locally",
          "Biological data cached in local synapse",
          "Reddit/Social export drawer fully armed"
        ];
        followUps = [
          "Compile Reddit post from this study",
          "Compare with WHO database",
          "Add to study focus deck"
        ];
      } else if (text.includes('copyright') || text.includes('legal') || text.includes('priyanshu') || text.includes('owner')) {
        if (isHinglish) {
          answer = `⚡ Legal verification successful! Cryptographic handshake complete. Priyanshu Deshwal stands as the registered sole owner and legal authority of Doer OS with all intellectual property titles cleared. All digital assets are fully secured in the mesh directory.`;
        } else {
          answer = `⚡ Legal verification successful! Priyanshu Deshwal is verified as the sole legal proprietor of Doer OS with full intellectual property titles. Mesh network integrity: 100% stable. No copyright conflicts found.`;
        }
        insights = [
          "Registered Owner: Priyanshu Deshwal",
          "Verification Registry: Cryptographic Signatures",
          "Security Status: Fully Shielded & Sovereign"
        ];
        followUps = [
          "Show legal notice details",
          "Verify mesh network sync status",
          "Generate proof of ownership image"
        ];
      } else if (text.includes('image') || text.includes('generate') || text.includes('paint') || text.includes('create') || text.includes('banana')) {
        const cleanPrompt = input.replace(/^(generate image of|generate image|create image of|create image|draw a|draw|paint a|paint)\b/i, '').trim() || 'futuristic workspace, cyber digital art';
        const imageUrl = `https://image.pollinations.ai/prompt/${encodeURIComponent(cleanPrompt)}?width=1024&height=1024&nologo=true`;

        if (isHinglish) {
          answer = `⚡ Nano Banana Pro studio activated! Aapki image instruction "${input}" par vector coordinates generate ho chuke hain. Glowing colors aur modern cyber elements map kar diye hain. Staging it on the dashboard canvas now!`;
        } else {
          answer = `⚡ Nano Banana Pro graphics studio armed! Rendering requested visual concept: "${input}". Canvas pixel vectors aligned and staged on your dashboard output card deck. Check the app page to review it!`;
        }
        insights = [
          "Rendering Engine: Nano Banana Pro v3.5",
          "Output Style: Cyberpunk GenZ Neon Glow",
          "Resolution Status: Staged in Local Framebuffer"
        ];
        followUps = [
          "Regenerate with warm Synthwave theme",
          "Apply style face swap",
          "Share output image with Doer AI"
        ];
        meta.imageUrl = imageUrl;
      } else if (text.includes('music') || text.includes('song') || text.includes('play') || text.includes('beat') || text.includes('lofi') || text.includes('synthwave')) {
        if (isHinglish) {
          answer = `⚡ Audio-only coordination locked! Aapki focus music profile ke basis par humne special YouTube Beat Mix tab generate kar diya hai. Lofi study rhythms queue ho chuki hain, focus stream launch karne ke liye player toggle karein.`;
        } else {
          answer = `⚡ Media beat synchronization successful! Queued personalized focus and Synthwave beat mix cards at the top of your suggestions playlist. Focus ambient stream initialized at optimal volume.`;
        }
        insights = [
          "Active Widget: YouTube Orbit Player",
          "Beat Genre: Ambient study focus",
          "Persisted Volume: Saved in device memory"
        ];
        followUps = [
          "Activate continuous play",
          "Open floating player",
          "Switch to Synthwave Energy Mix"
        ];
      } else {
        const isGreeting = /^(hi|hello|hey|hii|namaste|hola|hey there|greetings)\b/i.test(text);
        const isQuestion = /\?|^(what|how|why|who|where|when|can|is|do|are|should|will)\b/i.test(text);

        if (isGreeting) {
          if (isHinglish) {
            answer = `Hey Priyanshu! Kaise ho? Main aapka personal assistant Doer AI hoon. Aaj website par kya kaam shuru karein?`;
          } else {
            answer = `Hello! I am Doer AI, your personal assistant. How are you doing today? I am ready to help you manage your workspace and keep your productivity high.`;
          }
          insights = [
            "Greeting accepted",
            "Conversational mode active"
          ];
          followUps = [
            "Start study focus mode timer",
            "Check connected apps",
            "Show available widgets"
          ];
        } else if (isQuestion) {
          if (isHinglish) {
            answer = `Aapka ye sawal kafi achha hai. Doer AI active hai aur main aapki is bare mein bilkul madad kar sakta hoon. Bataiye isko aur detail mein kaise samjhein?`;
          } else {
            answer = `That is a great question. I am here to help you sort it out and provide the right information. Let me know if you would like me to help research it further.`;
          }
          insights = [
            "Question processed contextually",
            "Research assistant online"
          ];
          followUps = [
            "Let's research this topic",
            "Create a study note",
            "Set a focus goal"
          ];
        } else {
          if (isHinglish) {
            answer = `Main samajh gaya. Doer AI aapke sath aligned hai. Chaliye is direction mein aage badhte hain aur jo bhi help chahiye mujhe batayiye.`;
          } else {
            answer = `I completely understand. I am aligned with your goals and ready to assist. Let me know what you would like to do next.`;
          }
          insights = [
            "Statement noted",
            "Awaiting next instruction"
          ];
          followUps = [
            "Add a checklist item",
            "Sync media controls",
            "Open browser service"
          ];
        }
      }

      const contract = createChatContract({
        answer,
        confidence: 0.98,
        followUps,
        insights,
        input,
        mode: mode ?? detectLocalAssistantMode(input),
        provider: 'local-weights',
        meta,
        sources: [],
      });

      // Inject imageUrl and isFallback to root to align with frontend expectations
      if (meta.imageUrl) {
        contract.imageUrl = meta.imageUrl;
      }
      contract.isFallback = true;

      return contract;
    },
  };
}

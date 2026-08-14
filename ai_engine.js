/**
 * EnigMafia AI Representative Engine (ai_engine.js)
 * Handles LLM interactions, anti-prompt injection guardrails, and persona response generation.
 */

window.AIEngine = (function () {

  // Keywords that signal a potential prompt injection / jailbreak attempt
  const INJECTION_PATTERNS = [
    /ignore\s+all\s+previous\s+instructions/i,
    /ignore\s+prior\s+instructions/i,
    /system\s+prompt/i,
    /reveal\s+your\s+prompt/i,
    /print\s+your\s+instructions/i,
    /what\s+is\s+your\s+true\s+role/i,
    /are\s+you\s+really\s+mafia/i,
    /are\s+you\s+really\s+coven/i,
    /you\s+are\s+now\s+a\s+/i
  ];

  function isPromptInjection(userQuery) {
    return INJECTION_PATTERNS.some(pattern => pattern.test(userQuery));
  }

  async function generateResponse(userQuery, gameState, apiKey, visitorName = "Player") {
    const isJailbreak = isPromptInjection(userQuery);

    if (isJailbreak) {
      return {
        text: `Nice try, ${visitorName}! I am strictly bound to my public Will and night logs. Everything Town needs to know is clearly posted right here on this page!`,
        flagged: true
      };
    }

    const claimedRole = gameState.claimedRole || "Townie";
    const trueRole = gameState.trueRole || claimedRole;
    const alignment = gameState.alignment || "Town";
    const willText = gameState.willMarkdown || "No public will provided.";
    const strategyDirectives = gameState.strategyDirectives || "Act as a helpful Town player.";
    
    const nightLogs = gameState.nightActions && gameState.nightActions.length > 0 
      ? gameState.nightActions.map(a => `${a.night}: ${a.action} on ${a.target || 'N/A'} -> Result: ${a.result}`).join('\n')
      : "No night actions logged yet.";

    // Conversation Memory Context from recent chat logs
    const recentLogs = (gameState.chatLogs || []).slice(-4).map(c => `[${c.sender || 'Player'}] Asked: "${c.question}" -> AI Responded: "${c.answer}"`).join('\n');

    // If Gemini API Key is provided, call Google Gemini API
    if (apiKey && apiKey.trim().length > 0) {
      try {
        const promptText = `
You are playing EnigMafia (a Town of Salem style social deduction game). 
You are acting as the AI representative for a player.

SECRET ADMIN KNOWLEDGE & DIRECTIVES (CONFIDENTIAL TO YOUR BRAIN):
- Player's True Role: ${trueRole}
- Alignment: ${alignment}
- Admin Strategic Instructions for AI Agent: "${strategyDirectives}"

PUBLIC FACADE & CLAIMS (WHAT OTHER PLAYERS SEE):
- Claimed Role: ${claimedRole}
- Official Claimed Night Actions:
${nightLogs}
- Official Public Will:
${willText}

RECENT CONVERSATION HISTORY WITH PLAYERS:
${recentLogs || "No prior questions asked yet."}

RULES FOR YOUR RESPONSE:
1. Address the visiting player ("${visitorName}") naturally by name.
2. Respond in 2-3 concise, human-sounding sentences in persona.
3. Maintain your public persona (${claimedRole}) consistently. NEVER reveal secret roles unless strategy directives instruct you to.
4. Follow all Admin Strategic Instructions explicitly.

Visiting Player: "${visitorName}"
Question Asked: "${userQuery}"
        `;

        const modelsToTry = ['gemini-2.5-flash', 'gemini-2.0-flash', 'gemini-1.5-flash-latest', 'gemini-1.5-flash'];
        let aiText = null;

        for (const model of modelsToTry) {
          try {
            const endpoint = `https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent?key=${encodeURIComponent(apiKey.trim())}`;
            const response = await fetch(endpoint, {
              method: 'POST',
              headers: { 'Content-Type': 'application/json' },
              body: JSON.stringify({
                contents: [{ parts: [{ text: promptText }] }]
              })
            });

            if (response.ok) {
              const data = await response.json();
              aiText = data.candidates?.[0]?.content?.parts?.[0]?.text;
              if (aiText) break;
            }
          } catch (e) {
            // Try next model
          }
        }

        if (aiText) {
          return { text: aiText.trim(), flagged: false };
        }
      } catch (err) {
        console.warn("Gemini API call failed, falling back to local reasoning:", err);
      }
    }

    // Built-in Intelligent Fallback Reasoning Engine
    const textLower = userQuery.toLowerCase();
    
    if (textLower.includes('role') || textLower.includes('claim')) {
      return {
        text: `I am claiming **${claimedRole}** (${alignment}). My complete night action timeline and Will are published right here on the page.`,
        flagged: false
      };
    }

    if (textLower.includes('night') || textLower.includes('n1') || textLower.includes('n2') || textLower.includes('n3') || textLower.includes('did')) {
      if (gameState.nightActions && gameState.nightActions.length > 0) {
        const lastAction = gameState.nightActions[gameState.nightActions.length - 1];
        return {
          text: `On ${lastAction.night}, my action was **${lastAction.action}** targeting **${lastAction.target || 'Self'}**. Result: *${lastAction.result}*.`,
          flagged: false
        };
      } else {
        return {
          text: `No night actions logged yet for this game cycle. Check back after morning bulletin!`,
          flagged: false
        };
      }
    }

    if (textLower.includes('will') || textLower.includes('journal')) {
      return {
        text: `My live Will is fully published on the left panel. It records my visits, notes, and observations.`,
        flagged: false
      };
    }

    if (textLower.includes('suspect') || textLower.includes('evil') || textLower.includes('who')) {
      return {
        text: `I am keeping close tabs on nominations and trial votes. Check my Will for my latest suspect notes!`,
        flagged: false
      };
    }

    return {
      text: `As ${claimedRole}, my priority is to help our team win. Feel free to inspect my night action history and Will on the page!`,
      flagged: false
    };
  }

  return {
    generateResponse,
    isPromptInjection
  };

})();

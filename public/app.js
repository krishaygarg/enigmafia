/**
 * EnigMafia Hub & Admin Dashboard Main Application Logic (app.js)
 */

document.addEventListener('DOMContentLoaded', () => {

  const DEFAULT_STATE = {
    playerTitle: "EnigMafia Player Hub",
    secretKey: "ENIGMA_SECRET_123",
    claimedRole: "Sheriff",
    alignment: "Town",
    trueRole: "Godfather",
    claimNotes: "Providing transparent night logs to keep Town safe.",
    strategyDirectives: "I am Godfather claiming Sheriff. Defend Player A as clean. If anyone asks about Player B, say they voted suspiciously on trial.",
    apiKey: "",
    willMarkdown: `# Official Will of Sheriff\n\n**N1:** Visited *Player A* -> Result: Innocent/Clean\n**N2:** Visited *Player B* -> Result: Suspicious (Mafia/Coven)\n\n> Note: Push for Player B nomination during trial!`,
    nightActions: [
      { night: "N1", target: "Player A", action: "Check", result: "Innocent / Clean", note: "Routine N1 check." },
      { night: "N2", target: "Player B", action: "Check", result: "Suspicious", note: "High suspicion." }
    ],
    chatLogs: []
  };

  let appState = loadState();
  let isAdminUnlocked = false;

  initApp();

  async function initApp() {
    await fetchStateFromApi();
    checkSecretAccess();
    setupEventListeners();
    renderUI();
  }

  async function fetchStateFromApi() {
    try {
      const res = await fetch('/api/state');
      if (res.ok) {
        const json = await res.json();
        if (json.data) {
          appState = { ...DEFAULT_STATE, ...json.data };
          localStorage.setItem('enigmafia_app_state', JSON.stringify(appState));
        }
      }
    } catch (e) {
      console.warn("Using local storage fallback for state load:", e);
    }

    try {
      const logRes = await fetch('/api/logs');
      if (logRes.ok) {
        const logJson = await logRes.json();
        if (logJson.logs && logJson.logs.length > 0) {
          appState.chatLogs = logJson.logs;
        }
      }
    } catch (e) {
      console.warn("Using local storage fallback for logs load:", e);
    }
  }

  function loadState() {
    try {
      const saved = localStorage.getItem('enigmafia_app_state');
      if (saved) return { ...DEFAULT_STATE, ...JSON.parse(saved) };
    } catch (e) { console.error("Error loading state:", e); }
    return { ...DEFAULT_STATE };
  }

  async function saveState() {
    try {
      localStorage.setItem('enigmafia_app_state', JSON.stringify(appState));
    } catch (e) { console.error("Error saving state:", e); }

    try {
      await fetch('/api/state', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(appState)
      });
    } catch (e) {
      console.warn("Cloudflare D1 save fallback:", e);
    }

    renderUI();
  }

  function checkSecretAccess() {
    const urlParams = new URLSearchParams(window.location.search);
    const editToken = urlParams.get('edit') || window.location.hash.replace('#edit=', '');

    if (editToken && editToken === appState.secretKey) {
      isAdminUnlocked = true;
      document.body.classList.remove('public-mode');
      document.body.classList.add('admin-mode');
      
      document.getElementById('mode-toggle-group').style.display = 'flex';
      document.getElementById('nav-mode-label').textContent = 'Admin Operations Dashboard';
      
      // Default to Admin View when logged in
      switchView('admin');
      showToast("Unlocked Admin Operations Dashboard");
    } else {
      switchView('public');
    }
  }

  function switchView(viewName) {
    document.querySelectorAll('.view-container').forEach(v => v.classList.remove('active'));
    document.querySelectorAll('.mode-btn').forEach(b => b.classList.remove('active'));

    if (viewName === 'admin' && isAdminUnlocked) {
      document.getElementById('admin-view').classList.add('active');
      document.getElementById('btn-view-admin').classList.add('active');
      document.getElementById('nav-mode-label').textContent = 'Admin Command Dashboard';
    } else {
      document.getElementById('public-view').classList.add('active');
      if (document.getElementById('btn-view-public')) {
        document.getElementById('btn-view-public').classList.add('active');
      }
      document.getElementById('nav-mode-label').textContent = 'Public Read-Only View';
    }
  }

  function renderUI() {
    // 1. Render Public View Elements
    document.getElementById('pub-claimed-role').textContent = appState.claimedRole;
    document.getElementById('pub-claim-notes').textContent = appState.claimNotes || "";

    const badge = document.getElementById('pub-alignment-badge');
    badge.className = `badge badge-${appState.alignment.toLowerCase()}`;
    badge.textContent = appState.alignment;

    const willContent = document.getElementById('pub-will-content');
    if (window.marked && appState.willMarkdown) {
      willContent.innerHTML = marked.parse(appState.willMarkdown);
    } else {
      willContent.textContent = appState.willMarkdown || "No public will provided.";
    }

    renderPublicTimeline();

    // 2. Render Admin Dashboard Elements (if unlocked)
    if (isAdminUnlocked) {
      document.getElementById('adm-stat-claimed').textContent = appState.claimedRole;
      document.getElementById('adm-stat-true').textContent = appState.trueRole || appState.claimedRole;
      document.getElementById('adm-stat-inquiries').textContent = (appState.chatLogs || []).length;
      document.getElementById('inbox-count-badge').textContent = (appState.chatLogs || []).length;

      document.getElementById('adm-claimed-role').value = appState.claimedRole;
      document.getElementById('adm-true-role').value = appState.trueRole || "";
      document.getElementById('adm-alignment').value = appState.alignment;
      document.getElementById('adm-strategy-notes').value = appState.strategyDirectives || "";
      document.getElementById('adm-will-markdown').value = appState.willMarkdown || "";
      document.getElementById('adm-api-key').value = appState.apiKey || "";

      const currentBaseUrl = window.location.origin + window.location.pathname;
      document.getElementById('adm-secret-url').value = `${currentBaseUrl}?edit=${encodeURIComponent(appState.secretKey)}`;

      renderAdminChatLogs();
      renderAdminNightTable();
    }
  }

  function renderPublicTimeline() {
    const list = document.getElementById('pub-timeline-list');
    list.innerHTML = '';

    if (!appState.nightActions || appState.nightActions.length === 0) {
      list.innerHTML = `<div style="font-size: 0.825rem; color: var(--text-dim); text-align: center; padding: 0.75rem;">No claimed night actions logged.</div>`;
      return;
    }

    appState.nightActions.forEach(item => {
      const row = document.createElement('div');
      row.className = 'timeline-row';
      row.innerHTML = `
        <span class="timeline-tag">${item.night}</span>
        <div class="timeline-info">
          <strong>${item.action}</strong> ${item.target ? `<span class="timeline-target">@${item.target}</span>` : ''}
          <div class="timeline-result">Result: <strong>${item.result}</strong></div>
        </div>
      `;
      list.appendChild(row);
    });
  }

  function renderAdminChatLogs() {
    const feed = document.getElementById('admin-chat-logs-feed');
    feed.innerHTML = '';

    if (!appState.chatLogs || appState.chatLogs.length === 0) {
      feed.innerHTML = `<div style="font-size: 0.85rem; color: var(--text-dim); text-align: center; padding: 2rem;">No player messages recorded yet.</div>`;
      return;
    }

    [...appState.chatLogs].reverse().forEach(log => {
      const card = document.createElement('div');
      card.className = `inbox-card ${log.flagged ? 'flagged' : ''}`;
      card.innerHTML = `
        <div class="inbox-meta">
          <span style="color: var(--primary); font-weight: 700; font-size: 0.85rem;"><i class="fa-solid fa-user"></i> ${escapeHtml(log.sender || 'Player')}</span>
          <span><i class="fa-solid fa-clock"></i> ${log.time}</span>
          ${log.flagged ? `<span style="color:#ef4444; font-weight:700;"><i class="fa-solid fa-triangle-exclamation"></i> Trick Question Flagged</span>` : ''}
        </div>
        <div class="inbox-question">Question from <strong>${escapeHtml(log.sender || 'Player')}</strong>: "${escapeHtml(log.question)}"</div>
        <div class="inbox-answer">AI Answer: "${escapeHtml(log.answer)}"</div>
      `;
      feed.appendChild(card);
    });
  }

  function renderAdminNightTable() {
    const container = document.getElementById('adm-night-list-table');
    container.innerHTML = '';

    if (!appState.nightActions || appState.nightActions.length === 0) {
      container.innerHTML = `<div style="font-size: 0.8rem; color: var(--text-dim); padding: 0.5rem;">No night entries.</div>`;
      return;
    }

    appState.nightActions.forEach((item, index) => {
      const row = document.createElement('div');
      row.className = 'timeline-row';
      row.style.marginBottom = '0.4rem';
      row.innerHTML = `
        <span class="timeline-tag">${item.night}</span>
        <div class="timeline-info">
          <strong>${item.action}</strong> (${item.target || 'Self'}) -> ${item.result}
        </div>
        <button class="btn btn-danger btn-sm btn-delete-entry" data-index="${index}"><i class="fa-solid fa-trash"></i> Delete</button>
      `;
      container.appendChild(row);
    });

    document.querySelectorAll('.btn-delete-entry').forEach(btn => {
      btn.addEventListener('click', (e) => {
        const idx = parseInt(e.currentTarget.getAttribute('data-index'), 10);
        appState.nightActions.splice(idx, 1);
        saveState();
        showToast("Removed night entry.");
      });
    });
  }

  function setupEventListeners() {
    // Mode Switcher Buttons
    document.getElementById('btn-view-admin').addEventListener('click', (e) => { e.preventDefault(); switchView('admin'); });
    document.getElementById('btn-view-public').addEventListener('click', (e) => { e.preventDefault(); switchView('public'); });

    // Share Public Link
    document.getElementById('btn-copy-public-link').addEventListener('click', (e) => {
      e.preventDefault();
      const publicUrl = window.location.origin + window.location.pathname;
      navigator.clipboard.writeText(publicUrl);
      showToast("Copied Public Link!");
    });

    // Admin Tab Navigation
    document.querySelectorAll('.admin-tab').forEach(tab => {
      tab.addEventListener('click', (e) => {
        e.preventDefault();
        document.querySelectorAll('.admin-tab').forEach(t => t.classList.remove('active'));
        document.querySelectorAll('.admin-tab-pane').forEach(p => p.classList.remove('active'));

        e.currentTarget.classList.add('active');
        const targetId = e.currentTarget.getAttribute('data-target');
        document.getElementById(targetId).classList.add('active');
      });
    });

    // Save Real Information Form
    document.getElementById('form-real-info').addEventListener('submit', (e) => {
      e.preventDefault();
      appState.trueRole = document.getElementById('adm-true-role').value.trim();
      appState.claimedRole = document.getElementById('adm-claimed-role').value.trim();
      appState.alignment = document.getElementById('adm-alignment').value;
      appState.strategyDirectives = document.getElementById('adm-strategy-notes').value.trim();
      
      saveState();
      showToast("Saved Real Info & AI Context Memory!");
    });

    // Update Will Form
    document.getElementById('form-will-editor').addEventListener('submit', (e) => {
      e.preventDefault();
      appState.willMarkdown = document.getElementById('adm-will-markdown').value;
      saveState();
      showToast("Updated Public Will!");
    });

    // Add Night Entry
    document.getElementById('form-adm-add-night').addEventListener('submit', (e) => {
      e.preventDefault();
      const night = document.getElementById('adm-night-num').value.trim();
      const target = document.getElementById('adm-night-target').value.trim();
      const action = document.getElementById('adm-night-action').value.trim();
      const result = document.getElementById('adm-night-result').value.trim();

      if (!night || !action) return;

      appState.nightActions.push({ night, target, action, result });
      saveState();

      document.getElementById('adm-night-target').value = '';
      document.getElementById('adm-night-action').value = '';
      document.getElementById('adm-night-result').value = '';
      document.getElementById('adm-night-num').value = `N${appState.nightActions.length + 1}`;
      showToast(`Added ${night} Action!`);
    });

    // Auto Parse Bulletin
    document.getElementById('adm-btn-parse-bulletin').addEventListener('click', (e) => {
      e.preventDefault();
      const text = document.getElementById('adm-smart-bulletin').value.trim();
      if (!text) return;

      const nightMatch = text.match(/N\d+/i) || [`N${appState.nightActions.length + 1}`];
      appState.nightActions.push({
        night: nightMatch[0].toUpperCase(),
        target: "Target Player",
        action: "Action Claim",
        result: text.substring(0, 70)
      });
      saveState();
      document.getElementById('adm-smart-bulletin').value = '';
      showToast("Parsed and added night entry!");
    });

    // Save API Key
    document.getElementById('adm-btn-save-key').addEventListener('click', (e) => {
      e.preventDefault();
      appState.apiKey = document.getElementById('adm-api-key').value.trim();
      saveState();
      showToast("Saved Gemini Key!");
    });

    // Copy Secret Admin URL
    document.getElementById('adm-btn-copy-secret').addEventListener('click', (e) => {
      e.preventDefault();
      const input = document.getElementById('adm-secret-url');
      navigator.clipboard.writeText(input.value);
      showToast("Copied Secret Admin Link!");
    });

    // Clear Chat Logs
    document.getElementById('adm-btn-clear-chat').addEventListener('click', (e) => {
      e.preventDefault();
      if (confirm("Clear all player chat history?")) {
        appState.chatLogs = [];
        saveState();
        showToast("Chat history cleared.");
      }
    });

    // Check if Visitor Name is already set in sessionStorage
    checkVisitorIdentity();

    // Identity Gate Form Submit
    const identityForm = document.getElementById('form-identity-gate');
    if (identityForm) {
      identityForm.addEventListener('submit', (e) => {
        e.preventDefault();
        const nameInput = document.getElementById('public-visitor-name');
        const visitorName = nameInput ? nameInput.value.trim() : '';

        if (!visitorName) return;

        sessionStorage.setItem('enigmafia_visitor_name', visitorName);
        unlockChatWindow(visitorName);
      });
    }

    // Public Chat Widget Submission
    const chatInput = document.getElementById('public-chat-input');
    const sendBtn = document.getElementById('btn-send-public-chat');

    async function handleChatSubmit() {
      if (!chatInput) return;
      const visitorName = sessionStorage.getItem('enigmafia_visitor_name') || 'Player';
      const question = chatInput.value.trim();
      if (!question) return;

      chatInput.value = '';
      await sendPlayerQuestion(question, visitorName);
    }

    if (sendBtn) {
      sendBtn.addEventListener('click', (e) => {
        e.preventDefault();
        e.stopPropagation();
        handleChatSubmit();
      });
    }

    if (chatInput) {
      chatInput.addEventListener('keydown', (e) => {
        if (e.key === 'Enter') {
          e.preventDefault();
          e.stopPropagation();
          handleChatSubmit();
        }
      });
    }

    document.querySelectorAll('.chip-btn').forEach(chip => {
      chip.addEventListener('click', async (e) => {
        e.preventDefault();
        e.stopPropagation();
        const visitorName = sessionStorage.getItem('enigmafia_visitor_name') || 'Player';
        const q = e.currentTarget.getAttribute('data-question');
        if (q) await sendPlayerQuestion(q, visitorName);
      });
    });
  }

  function checkVisitorIdentity() {
    const savedName = sessionStorage.getItem('enigmafia_visitor_name');
    if (savedName) {
      unlockChatWindow(savedName);
    }
  }

  function unlockChatWindow(visitorName) {
    const gate = document.getElementById('chat-identity-gate');
    const content = document.getElementById('chat-window-content');
    const status = document.getElementById('chat-agent-status');

    if (gate) gate.style.display = 'none';
    if (content) content.style.display = 'flex';
    if (status) status.innerHTML = `<i class="fa-solid fa-circle text-success"></i> Connected as <strong>${escapeHtml(visitorName)}</strong>`;
  }

  async function sendPlayerQuestion(question, visitorName = "Player") {
    const stream = document.getElementById('public-chat-stream');

    // Append User Message
    const userMsg = document.createElement('div');
    userMsg.className = 'message msg-user';
    userMsg.innerHTML = `
      <div class="msg-bubble"><strong>${escapeHtml(visitorName)}:</strong> ${escapeHtml(question)}</div>
      <span class="msg-time">${new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}</span>
    `;
    stream.appendChild(userMsg);
    stream.scrollTop = stream.scrollHeight;

    // Temp Thinking Message
    const tempBotMsg = document.createElement('div');
    tempBotMsg.className = 'message msg-bot';
    tempBotMsg.innerHTML = `<div class="msg-bubble"><i class="fa-solid fa-spinner fa-spin"></i> Thinking...</div>`;
    stream.appendChild(tempBotMsg);
    stream.scrollTop = stream.scrollHeight;

    // Call AI Engine with Persisted Context & Visitor Identity
    const response = await window.AIEngine.generateResponse(question, appState, appState.apiKey, visitorName);

    tempBotMsg.innerHTML = `
      <div class="msg-bubble">${escapeHtml(response.text)}</div>
      <span class="msg-time">${new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}</span>
    `;
    stream.scrollTop = stream.scrollHeight;

    // Record Log Entry in State (Persisted)
    appState.chatLogs.push({
      sender: visitorName,
      time: new Date().toLocaleTimeString() + ' ' + new Date().toLocaleDateString(),
      question: question,
      answer: response.text,
      flagged: response.flagged
    });
    saveState(true);
  }

  function showToast(msg) {
    const toast = document.getElementById('toast');
    document.getElementById('toast-msg').textContent = msg;
    toast.classList.add('show');
    setTimeout(() => toast.classList.remove('show'), 2500);
  }

  function escapeHtml(str) {
    const div = document.createElement('div');
    div.textContent = str;
    return div.innerHTML;
  }

});

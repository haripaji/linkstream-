// =========================================================
// Link_Stream — DMs, Groups & Community Chat Module (chats.js)
// Server-ready via window.chatDb (fallback: window.db)
// =========================================================

window.LinkStreamChats = (function () {
  const chatClient = (typeof chatDb !== 'undefined') ? chatDb : db;
  const profileClient = (typeof socialDb !== 'undefined') ? socialDb : db;

  let activeMode = 'dms'; // 'dms' | 'groups' | 'lives'
  let activeRoom = 'general';
  let activePeer = null;
  let peersCache = [];
  let blockedIds = new Set();
  let realtimeChannel = null;
  let pollTimer = null;
  let initialized = false;

  const ROOMS = [
    { slug: 'general', label: '💬 General Lounge', desc: 'Sabhi Link_Stream members ke liye open chat' },
    { slug: 'creators', label: '🎬 Creators Hub', desc: 'Shorts, edits aur growth tips' },
    { slug: 'live-stage', label: '🔴 Community Live', desc: 'Live watch-party aur Q&A room' }
  ];

  function escapeHtml(str) {
    return String(str ?? '')
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;');
  }

  function injectStylesOnce() {
    if (document.getElementById('lsChatsStyles')) return;
    const style = document.createElement('style');
    style.id = 'lsChatsStyles';
    style.textContent = `
      .ls-chat-shell { max-width: 760px; margin: 12px auto 20px; padding: 0 12px; }
      .ls-chat-card { background: var(--bg-surface); border: 1px solid var(--border-color); border-radius: var(--radius-lg); padding: 14px; }
      .ls-chat-tabs { display: flex; gap: 8px; margin-bottom: 12px; overflow-x: auto; scrollbar-width: none; }
      .ls-chat-tabs::-webkit-scrollbar { display: none; }
      .ls-peer-strip { display: flex; gap: 8px; overflow-x: auto; padding-bottom: 8px; margin-bottom: 10px; scrollbar-width: none; }
      .ls-peer-strip::-webkit-scrollbar { display: none; }
      .ls-peer-chip { flex: 0 0 auto; display: inline-flex; align-items: center; gap: 6px; padding: 7px 12px; border-radius: var(--radius-pill); background: var(--bg-card); border: 1px solid var(--border-color); color: var(--text-main); font-size: 12px; font-weight: 700; cursor: pointer; }
      .ls-peer-chip.active { border-color: var(--accent); background: rgba(255, 71, 87, 0.16); }
      .ls-msg-feed { display: flex; flex-direction: column; gap: 8px; max-height: 360px; overflow-y: auto; padding: 10px; background: var(--bg-card); border-radius: var(--radius-md); margin-bottom: 10px; }
      .ls-msg-bubble { max-width: 82%; padding: 9px 12px; border-radius: 12px; background: var(--bg-surface); border: 1px solid var(--border-color); font-size: 13px; }
      .ls-msg-bubble.mine { align-self: flex-end; background: rgba(255, 71, 87, 0.18); border-color: rgba(255, 71, 87, 0.45); }
      .ls-msg-meta { font-size: 11px; color: var(--text-muted); margin-bottom: 3px; display: flex; align-items: center; gap: 5px; }
      .ls-chat-form { display: flex; gap: 8px; }
      .ls-chat-form input { flex: 1; padding: 10px 14px; border-radius: var(--radius-pill); border: 1px solid var(--border-color); background: var(--bg-input); color: var(--text-main); font-size: 13px; outline: none; }
      .ls-chat-form button { padding: 10px 16px; border-radius: var(--radius-pill); border: none; background: var(--accent); color: #fff; font-size: 13px; font-weight: 700; cursor: pointer; }
    `;
    document.head.appendChild(style);
  }

  function renderShell(container) {
    container.innerHTML = `
      <div class="ls-chat-shell">
        <div class="ls-chat-card">
          <div class="ls-chat-tabs" id="lsChatModeTabs">
            <button type="button" class="tab-btn active" data-mode="dms">Direct Messages</button>
            <button type="button" class="tab-btn" data-mode="groups">Groups</button>
            <button type="button" class="tab-btn" data-mode="lives">Community (Lives)</button>
          </div>

          <div id="lsChatSubBar" class="ls-peer-strip"></div>
          <div id="lsChatHeaderNote" style="font-size:12px; color:var(--text-muted); margin-bottom:8px;"></div>
          <div id="lsChatMessages" class="ls-msg-feed">
            <p style="color:var(--text-muted); font-size:13px; margin:0;">Loading messages...</p>
          </div>

          <form id="lsChatForm" class="ls-chat-form">
            <input type="text" id="lsChatInput" placeholder="Message likhein..." maxlength="2000" required />
            <button type="submit" id="lsChatSendBtn">Send</button>
          </form>
        </div>
      </div>
    `;

    document.getElementById('lsChatModeTabs').addEventListener('click', (e) => {
      const btn = e.target.closest('.tab-btn');
      if (!btn) return;
      activeMode = btn.dataset.mode;
      document.querySelectorAll('#lsChatModeTabs .tab-btn').forEach(b => b.classList.toggle('active', b === btn));
      if (activeMode === 'lives') activeRoom = 'live-stage';
      else if (activeMode === 'groups' && activeRoom === 'live-stage') activeRoom = 'general';
      renderSubBar();
      loadMessages();
      subscribeRealtime();
    });

    document.getElementById('lsChatForm').addEventListener('submit', handleSendMessage);
  }

  async function refreshPeersAndBlocks() {
    blockedIds.clear();
    peersCache = [];
    const { user } = window.LinkStreamAccount?.getState?.() || {};

    if (user) {
      const { data: blocks } = await profileClient.from('user_blocks').select('blocked_id').eq('blocker_id', user.id);
      (blocks || []).forEach(r => blockedIds.add(String(r.blocked_id)));
    }

    const { data: profiles } = await profileClient
      .from('profiles')
      .select('id, username, display_name, is_admin, is_premium')
      .limit(30);

    peersCache = (profiles || []).filter(p => !user || p.id !== user.id);
    if (!activePeer && peersCache.length) activePeer = peersCache[0];
  }

  function renderSubBar() {
    const subBar = document.getElementById('lsChatSubBar');
    const note = document.getElementById('lsChatHeaderNote');
    const input = document.getElementById('lsChatInput');
    const { user } = window.LinkStreamAccount?.getState?.() || {};

    if (activeMode === 'dms') {
      if (!user) {
        subBar.innerHTML = `<button type="button" class="signin-btn" onclick="LinkStreamAccount.openDrawer('signin')">Log In to DM</button>`;
        note.textContent = 'Direct Messages ke liye Log In karein.';
        input.disabled = true;
        return;
      }
      input.disabled = false;
      subBar.innerHTML = peersCache.length
        ? peersCache.map(p => {
            const selected = activePeer && activePeer.id === p.id;
            const tick = p.is_admin ? '<span class="verified-tick red-tick">✓</span>' : (p.is_premium ? '<span class="verified-tick blue-tick">✓</span>' : '');
            return `<button type="button" class="ls-peer-chip ${selected ? 'active' : ''}" onclick="LinkStreamChats.selectPeer('${p.id}')">@${escapeHtml(p.username)} ${tick}</button>`;
          }).join('')
        : `<span style="font-size:12px; color:var(--text-muted);">Koi doosra user nahi mila.</span>`;

      note.textContent = activePeer
        ? (blockedIds.has(String(activePeer.id)) ? `🚫 Aapne @${activePeer.username} ko block kiya hua hai.` : `Chatting with @${activePeer.username}`)
        : 'Upar kisi user ko chunein.';
    } else {
      const roomsToShow = activeMode === 'lives'
        ? ROOMS.filter(r => r.slug === 'live-stage')
        : ROOMS.filter(r => r.slug !== 'live-stage');

      subBar.innerHTML = roomsToShow.map(r => `
        <button type="button" class="ls-peer-chip ${activeRoom === r.slug ? 'active' : ''}" onclick="LinkStreamChats.selectRoom('${r.slug}')">${escapeHtml(r.label)}</button>
      `).join('');

      const curRoom = ROOMS.find(r => r.slug === activeRoom) || roomsToShow[0];
      note.textContent = curRoom ? curRoom.desc : '';
      input.disabled = !user;
      if (!user) input.placeholder = 'Community mein likhne ke liye Log In karein...';
      else input.placeholder = 'Message likhein...';
    }
  }

  function renderBadge(profile) {
    if (!profile) return '';
    if (profile.is_admin) return '<span class="verified-tick red-tick">✓</span>';
    if (profile.is_premium) return '<span class="verified-tick blue-tick">✓</span>';
    return '';
  }

  async function loadMessages() {
    const feed = document.getElementById('lsChatMessages');
    if (!feed) return;
    const { user } = window.LinkStreamAccount?.getState?.() || {};

    if (activeMode === 'dms') {
      if (!user || !activePeer) {
        feed.innerHTML = `<p style="color:var(--text-muted); font-size:13px; margin:0;">${!user ? 'Log In karke DMs dekhein.' : 'Koi user chunein.'}</p>`;
        return;
      }
      if (blockedIds.has(String(activePeer.id))) {
        feed.innerHTML = `<p style="color:#ff6b81; font-size:13px; margin:0;">Blocked user ke DMs hidden hain.</p>`;
        return;
      }

      const { data, error } = await chatClient
        .from('direct_messages')
        .select('id, sender_id, recipient_id, body, created_at')
        .or(`and(sender_id.eq.${user.id},recipient_id.eq.${activePeer.id}),and(sender_id.eq.${activePeer.id},recipient_id.eq.${user.id})`)
        .order('created_at', { ascending: true })
        .limit(80);

      if (error) {
        feed.innerHTML = `<p style="color:#ff6b81; font-size:12px; margin:0;">DMs load nahi ho sake: ${escapeHtml(error.message)}</p>`;
        return;
      }

      const rows = data || [];
      feed.innerHTML = rows.length
        ? rows.map(m => {
            const mine = m.sender_id === user.id;
            const senderObj = mine ? window.LinkStreamAccount.getState().profile : activePeer;
            const time = new Date(m.created_at).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
            return `
              <div class="ls-msg-bubble ${mine ? 'mine' : ''}">
                <div class="ls-msg-meta"><strong>@${escapeHtml(senderObj?.username || 'user')}</strong> ${renderBadge(senderObj)} <span>• ${time}</span></div>
                <div>${escapeHtml(m.body)}</div>
              </div>
            `;
          }).join('')
        : `<p style="color:var(--text-muted); font-size:13px; margin:0;">Abhi koi message nahi hai. Pehla message bhejein!</p>`;
      feed.scrollTop = feed.scrollHeight;
      return;
    }

    // Groups & Community Lives
    const { data, error } = await chatClient
      .from('community_messages')
      .select('id, sender_id, body, created_at, profiles(username, display_name, is_admin, is_premium)')
      .eq('room_slug', activeRoom)
      .order('created_at', { ascending: true })
      .limit(80);

    if (error) {
      feed.innerHTML = `<p style="color:#ff6b81; font-size:12px; margin:0;">Chat load nahi ho saki: ${escapeHtml(error.message)}</p>`;
      return;
    }

    const rows = (data || []).filter(m => !blockedIds.has(String(m.sender_id)));
    feed.innerHTML = rows.length
      ? rows.map(m => {
          const mine = user && m.sender_id === user.id;
          const prof = m.profiles || {};
          const time = new Date(m.created_at).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
          return `
            <div class="ls-msg-bubble ${mine ? 'mine' : ''}">
              <div class="ls-msg-meta"><strong>@${escapeHtml(prof.username || 'member')}</strong> ${renderBadge(prof)} <span>• ${time}</span></div>
              <div>${escapeHtml(m.body)}</div>
            </div>
          `;
        }).join('')
      : `<p style="color:var(--text-muted); font-size:13px; margin:0;">Is room mein abhi koi message nahi hai.</p>`;
    feed.scrollTop = feed.scrollHeight;
  }

  async function handleSendMessage(e) {
    e.preventDefault();
    const { user } = window.LinkStreamAccount?.getState?.() || {};
    if (!user) return window.LinkStreamAccount?.openDrawer?.('signin');

    const input = document.getElementById('lsChatInput');
    const body = (input.value || '').trim();
    if (!body) return;

    const btn = document.getElementById('lsChatSendBtn');
    btn.disabled = true;

    let error = null;
    if (activeMode === 'dms') {
      if (!activePeer || blockedIds.has(String(activePeer.id))) {
        btn.disabled = false;
        return;
      }
      ({ error } = await chatClient.from('direct_messages').insert([{
        sender_id: user.id,
        recipient_id: activePeer.id,
        body
      }]));
    } else {
      ({ error } = await chatClient.from('community_messages').insert([{
        room_slug: activeRoom,
        sender_id: user.id,
        body
      }]));
    }

    btn.disabled = false;
    if (error) return alert('Send failed: ' + error.message);
    input.value = '';
    loadMessages();
  }

  function subscribeRealtime() {
    if (realtimeChannel && typeof chatClient.removeChannel === 'function') {
      chatClient.removeChannel(realtimeChannel);
      realtimeChannel = null;
    }
    if (typeof chatClient.channel === 'function') {
      const table = activeMode === 'dms' ? 'direct_messages' : 'community_messages';
      realtimeChannel = chatClient
        .channel(`ls_chat_${activeMode}_${activeRoom}`)
        .on('postgres_changes', { event: 'INSERT', schema: 'public', table }, () => loadMessages())
        .subscribe();
    }
  }

  function selectPeer(peerId) {
    activePeer = peersCache.find(p => String(p.id) === String(peerId)) || activePeer;
    renderSubBar();
    loadMessages();
  }

  function selectRoom(slug) {
    activeRoom = slug;
    renderSubBar();
    loadMessages();
    subscribeRealtime();
  }

  async function init(containerSelector = '#viewChat') {
    const container = typeof containerSelector === 'string'
      ? document.querySelector(containerSelector)
      : containerSelector;
    if (!container) return;

    injectStylesOnce();
    if (!initialized) {
      renderShell(container);
      initialized = true;
      window.LinkStreamAccount?.subscribe?.(async () => {
        await refreshPeersAndBlocks();
        renderSubBar();
        loadMessages();
      });
    }

    await refreshPeersAndBlocks();
    renderSubBar();
    await loadMessages();
    subscribeRealtime();

    clearInterval(pollTimer);
    pollTimer = setInterval(() => {
      if (!container.hidden) loadMessages();
    }, 12000);
  }

  return { init, selectPeer, selectRoom };
})();

// =========================================================
// Link_Stream — Insta + WhatsApp + Telegram Chats (chats.js)
// Runs on Supabase Linktakl (chatDb) — Multi-Server Ready
// =========================================================

window.LinkStreamChats = (function () {
  const chatClient = (typeof chatDb !== 'undefined') ? chatDb : db;
  const profileClient = (typeof socialDb !== 'undefined') ? socialDb : db;

  let initialized = false;
  let activeView = 'list';
  let activeChat = { kind: 'saved', id: 'saved', title: 'Saved Messages', handle: 'Cloud Notes', is_admin: false, is_premium: false };
  let chatFilter = 'all';
  let searchQuery = '';
  let replyDraft = null;
  let peersCache = [];
  let customRooms = [];
  let blockedIds = new Set();
  let reactionsMap = {};
  let peerTyping = false;
  let typingTimer = null;
  let realtimeChannel = null;
  let presenceChannel = null;
  let pollTimer = null;

  const DEFAULT_GROUPS = [
    { id: 'general', title: 'Link_Stream General', handle: 'Community Group', badge: '💬' },
    { id: 'creators', title: 'Creators & Editors Hub', handle: 'Shorts • Reels • AI', badge: '🎬' },
    { id: 'live-stage', title: 'Live Watch Party', handle: 'Community Live Room', badge: '🔴' }
  ];

  function escapeHtml(str) {
    return String(str ?? '')
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;');
  }

  function loadStorage(key, fallback) {
    try {
      const raw = localStorage.getItem(key);
      return raw ? JSON.parse(raw) : fallback;
    } catch (_) {
      return fallback;
    }
  }

  function saveStorage(key, value) {
    try {
      localStorage.setItem(key, JSON.stringify(value));
    } catch (_) {}
  }

  function injectStylesOnce() {
    if (document.getElementById('lsOmniChatStyles')) return;
    const style = document.createElement('style');
    style.id = 'lsOmniChatStyles';
    style.textContent = `
      .omni-shell { max-width: 820px; margin: 10px auto 24px; padding: 0 12px; }
      .omni-card { background: var(--bg-surface); border: 1px solid var(--border-color); border-radius: var(--radius-lg); overflow: hidden; }
      .omni-top { display: flex; align-items: center; gap: 8px; padding: 10px 12px; background: var(--bg-card); border-bottom: 1px solid var(--border-color); }
      .omni-search { flex: 1; min-width: 0; padding: 8px 12px; border-radius: var(--radius-pill); border: 1px solid var(--border-color); background: var(--bg-input); color: var(--text-main); font-size: 13px; outline: none; }
      .omni-btn { border: none; background: var(--accent); color: #fff; border-radius: var(--radius-pill); padding: 8px 12px; font-size: 12px; font-weight: 700; cursor: pointer; white-space: nowrap; }
      .omni-filters { display: flex; gap: 6px; padding: 8px 12px; border-bottom: 1px solid var(--border-color); overflow-x: auto; scrollbar-width: none; }
      .omni-filters::-webkit-scrollbar { display: none; }
      .omni-new-panel { display: none; padding: 12px; background: var(--bg-card); border-bottom: 1px solid var(--border-color); }
      .omni-new-panel.open { display: block; }
      .omni-list { max-height: 480px; overflow-y: auto; }
      .omni-row { display: flex; align-items: center; gap: 11px; padding: 11px 14px; border-bottom: 1px solid var(--border-color); cursor: pointer; }
      .omni-row:hover { background: var(--bg-card); }
      .omni-av { width: 44px; height: 44px; border-radius: 50%; background: var(--accent); color: #fff; display: flex; align-items: center; justify-content: center; font-weight: 800; flex-shrink: 0; }
      .omni-av.saved { background: linear-gradient(135deg, #2563eb, #06b6d4); }
      .omni-av.group { background: linear-gradient(135deg, #7c3aed, #ec4899); }
      .omni-empty { padding: 26px 16px; text-align: center; display: flex; flex-direction: column; align-items: center; gap: 10px; }
      .omni-head { display: flex; align-items: center; justify-content: space-between; gap: 8px; padding: 10px 12px; background: var(--bg-card); border-bottom: 1px solid var(--border-color); }
      .omni-back { border: 1px solid var(--border-color); background: var(--bg-surface); color: var(--text-main); border-radius: var(--radius-pill); padding: 6px 11px; font-size: 12px; font-weight: 700; cursor: pointer; }
      .omni-feed { display: flex; flex-direction: column; gap: 8px; min-height: 300px; max-height: 430px; overflow-y: auto; padding: 12px; background: var(--bg-main); }
      .omni-bubble { max-width: 85%; padding: 9px 12px; border-radius: 14px; background: var(--bg-surface); border: 1px solid var(--border-color); font-size: 13px; }
      .omni-bubble.mine { align-self: flex-end; background: rgba(255, 71, 87, 0.18); border-color: rgba(255, 71, 87, 0.45); }
      .omni-meta { font-size: 10px; color: var(--text-muted); display: flex; justify-content: space-between; gap: 8px; margin-bottom: 3px; }
      .omni-ticks { color: #38bdf8; font-weight: 800; margin-left: 4px; }
      .omni-actions { display: flex; gap: 5px; margin-top: 6px; flex-wrap: wrap; }
      .omni-chip { border: 1px solid var(--border-color); background: var(--bg-card); color: var(--text-main); border-radius: var(--radius-pill); padding: 2px 7px; font-size: 11px; cursor: pointer; }
      .omni-reply { display: none; justify-content: space-between; align-items: center; padding: 7px 12px; background: var(--bg-card); border-top: 1px solid var(--border-color); font-size: 12px; }
      .omni-composer { display: flex; gap: 8px; padding: 10px 12px; border-top: 1px solid var(--border-color); background: var(--bg-surface); }
      .omni-composer input { flex: 1; padding: 10px 14px; border-radius: var(--radius-pill); border: 1px solid var(--border-color); background: var(--bg-input); color: var(--text-main); font-size: 13px; outline: none; }
      .omni-send { width: 42px; height: 42px; border-radius: 50%; border: none; background: var(--accent); color: #fff; font-size: 16px; font-weight: 800; cursor: pointer; flex-shrink: 0; }
    `;
    document.head.appendChild(style);
  }

  function tickHtml(obj) {
    if (!obj) return '';
    if (obj.is_admin) return '<span class="verified-tick red-tick">✓</span>';
    if (obj.is_premium) return '<span class="verified-tick blue-tick">✓</span>';
    return '';
  }

  function renderShell(container) {
    container.innerHTML = `
      <div class="omni-shell">
        <div class="omni-card">
          <div id="omniListPanel">
            <div class="omni-top">
              <strong style="font-size:14px;">💬 Chats</strong>
              <input type="search" class="omni-search" id="omniSearch" placeholder="Search DMs, @username, groups..." />
              <button type="button" class="omni-btn" id="omniNewBtn">+ New Chat</button>
            </div>
            <div class="omni-new-panel" id="omniNewPanel">
              <div style="display:flex; gap:8px; flex-wrap:wrap; margin-bottom:8px;">
                <input type="text" class="omni-search" id="omniHandleInput" placeholder="@username se DM shuru karein..." />
                <button type="button" class="omni-btn" id="omniStartDmBtn">Start DM</button>
              </div>
              <div style="display:flex; gap:8px; flex-wrap:wrap;">
                <input type="text" class="omni-search" id="omniGroupInput" placeholder="Naya Group / Room naam..." />
                <button type="button" class="omni-back" id="omniAddGroupBtn">+ Add Group</button>
              </div>
            </div>
            <div class="omni-filters" id="omniFilters">
              <button type="button" class="tab-btn active" data-f="all">All</button>
              <button type="button" class="tab-btn" data-f="dms">Direct</button>
              <button type="button" class="tab-btn" data-f="groups">Groups & Live</button>
            </div>
            <div class="omni-list" id="omniChatList">Loading chats...</div>
          </div>

          <div id="omniThreadPanel" style="display:none;">
            <div class="omni-head">
              <div style="display:flex; align-items:center; gap:10px; min-width:0;">
                <button type="button" class="omni-back" id="omniBackBtn">← Chats</button>
                <div style="min-width:0;">
                  <div id="omniThreadTitle" style="font-size:14px; font-weight:800;">Saved Messages</div>
                  <div id="omniThreadSub" style="font-size:11px; color:var(--text-muted);">Cloud Notes</div>
                </div>
              </div>
              <a id="omniProfileLink" href="profile.html" class="omni-back" style="text-decoration:none; display:none;">Profile</a>
            </div>
            <div class="omni-feed" id="omniFeed"></div>
            <div class="omni-reply" id="omniReplyBar">
              <span id="omniReplyText">Reply...</span>
              <button type="button" class="drawer-close" id="omniCancelReply">✕</button>
            </div>
            <form class="omni-composer" id="omniComposer">
              <input type="text" id="omniMsgInput" placeholder="Message likhein..." maxlength="2000" required />
              <button type="submit" class="omni-send" aria-label="Send">➤</button>
            </form>
          </div>
        </div>
      </div>
    `;

    document.getElementById('omniNewBtn').addEventListener('click', () => {
      document.getElementById('omniNewPanel').classList.toggle('open');
      document.getElementById('omniHandleInput').focus();
    });
    document.getElementById('omniStartDmBtn').addEventListener('click', startDmByHandle);
    document.getElementById('omniAddGroupBtn').addEventListener('click', addGroupRoom);
    document.getElementById('omniSearch').addEventListener('input', (e) => {
      searchQuery = e.target.value.trim().toLowerCase();
      renderChatList();
    });
    document.getElementById('omniFilters').addEventListener('click', (e) => {
      const btn = e.target.closest('.tab-btn');
      if (!btn) return;
      chatFilter = btn.dataset.f;
      document.querySelectorAll('#omniFilters .tab-btn').forEach(b => b.classList.toggle('active', b === btn));
      renderChatList();
    });
    document.getElementById('omniBackBtn').addEventListener('click', () => {
      activeView = 'list';
      replyDraft = null;
      document.getElementById('omniReplyBar').style.display = 'none';
      document.getElementById('omniThreadPanel').style.display = 'none';
      document.getElementById('omniListPanel').style.display = 'block';
    });
    document.getElementById('omniCancelReply').addEventListener('click', () => {
      replyDraft = null;
      document.getElementById('omniReplyBar').style.display = 'none';
    });
    document.getElementById('omniMsgInput').addEventListener('input', broadcastTyping);
    document.getElementById('omniComposer').addEventListener('submit', handleSend);
  }

  function broadcastTyping() {
    const { user } = window.LinkStreamAccount?.getState?.() || {};
    if (!user || !presenceChannel || activeChat.kind === 'saved') return;
    presenceChannel.send({ type: 'broadcast', event: 'typing', payload: { from: user.id, chat: activeChat.id } }).catch(() => {});
  }

  async function startDmByHandle() {
    const { user } = window.LinkStreamAccount?.getState?.() || {};
    if (!user) return window.LinkStreamAccount?.openDrawer?.('signin');
    const raw = (document.getElementById('omniHandleInput').value || '').trim().toLowerCase().replace(/^@+/, '');
    if (!raw) return;

    const { data: prof } = await profileClient
      .from('profiles')
      .select('id, username, display_name, is_admin, is_premium')
      .eq('username', raw)
      .maybeSingle();

    if (!prof) return alert(`@${raw} nahi mila.`);
    if (prof.id === user.id) return openThread({ kind: 'saved', id: 'saved', title: 'Saved Messages', handle: 'Cloud Notes' });

    if (!peersCache.some(p => p.id === prof.id)) peersCache.unshift(prof);
    document.getElementById('omniNewPanel').classList.remove('open');
    document.getElementById('omniHandleInput').value = '';
    openThread({
      kind: 'dm',
      id: prof.id,
      username: prof.username,
      title: prof.is_admin ? 'Admin' : `@${prof.username}`,
      handle: `@${prof.username}`,
      is_admin: Boolean(prof.is_admin),
      is_premium: Boolean(prof.is_premium)
    });
  }

  function addGroupRoom() {
    const name = (document.getElementById('omniGroupInput').value || '').trim();
    if (!name) return;
    const slug = name.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '') || ('room-' + Date.now());
    const room = { id: slug, title: name, handle: 'Custom Group Room', badge: '👥' };
    if (!customRooms.some(r => r.id === slug)) {
      customRooms.unshift(room);
      saveStorage('ls_omni_groups_v1', customRooms);
    }
    document.getElementById('omniNewPanel').classList.remove('open');
    document.getElementById('omniGroupInput').value = '';
    renderChatList();
    openThread({ kind: 'group', ...room });
  }

  async function refreshPeersAndBlocks() {
    blockedIds.clear();
    peersCache = [];
    const { user } = window.LinkStreamAccount?.getState?.() || {};
    if (user) {
      const { data: blocks } = await profileClient.from('user_blocks').select('blocked_id').eq('blocker_id', user.id);
      (blocks || []).forEach(r => blockedIds.add(String(r.blocked_id)));
    }
    const { data: profiles } = await profileClient.from('profiles').select('id, username, display_name, is_admin, is_premium').limit(40);
    peersCache = (profiles || []).filter(p => !user || p.id !== user.id);
  }

  function renderChatList() {
    const listEl = document.getElementById('omniChatList');
    if (!listEl) return;
    const { user } = window.LinkStreamAccount?.getState?.() || {};

    const rows = [];
    if (chatFilter === 'all' || chatFilter === 'groups') {
      [...customRooms, ...DEFAULT_GROUPS].forEach(g => {
        rows.push({ kind: 'group', id: g.id, title: g.title, handle: g.handle, avatarClass: 'group', avatarText: g.badge || '👥' });
      });
    }
    if (user && (chatFilter === 'all' || chatFilter === 'dms')) {
      rows.unshift({ kind: 'saved', id: 'saved', title: 'Saved Messages', handle: 'Personal notes & links', avatarClass: 'saved', avatarText: '🔖' });
      peersCache.forEach(p => {
        const blocked = blockedIds.has(String(p.id));
        rows.push({
          kind: 'dm',
          id: p.id,
          username: p.username,
          title: p.is_admin ? 'Admin' : `@${p.username}`,
          handle: blocked ? 'Blocked user' : `@${p.username}`,
          avatarClass: '',
          avatarText: (p.username || 'U')[0].toUpperCase(),
          is_admin: Boolean(p.is_admin),
          is_premium: Boolean(p.is_premium)
        });
      });
    }

    const filtered = rows.filter(r => !searchQuery || r.title.toLowerCase().includes(searchQuery) || r.handle.toLowerCase().includes(searchQuery));
    if (!filtered.length) {
      listEl.innerHTML = `
        <div class="omni-empty">
          <strong style="font-size:14px;">Abhi koi chat nahi hai</strong>
          <span style="font-size:12px; color:var(--text-muted);">Nayi DM shuru karein ya group room banayein.</span>
          <button type="button" class="omni-btn" onclick="document.getElementById('omniNewPanel').classList.add('open')">+ Chat jodein</button>
        </div>
      `;
      return;
    }

    listEl.innerHTML = filtered.map((r, i) => `
      <div class="omni-row" data-i="${i}">
        <div class="omni-av ${r.avatarClass}">${escapeHtml(r.avatarText)}</div>
        <div style="flex:1; min-width:0;">
          <div style="display:flex; justify-content:space-between; align-items:center;">
            <span style="font-size:14px; font-weight:700;">${escapeHtml(r.title)} ${tickHtml(r)}</span>
            <span style="font-size:10px; color:var(--text-muted);">${r.kind.toUpperCase()}</span>
          </div>
          <div style="font-size:12px; color:var(--text-muted); white-space:nowrap; overflow:hidden; text-overflow:ellipsis;">${escapeHtml(r.handle)}</div>
        </div>
      </div>
    `).join('');

    listEl.querySelectorAll('.omni-row').forEach((el, i) => el.addEventListener('click', () => openThread(filtered[i])));
  }

  async function openThread(chatObj) {
    activeChat = chatObj;
    activeView = 'thread';
    peerTyping = false;
    replyDraft = null;
    document.getElementById('omniReplyBar').style.display = 'none';
    document.getElementById('omniListPanel').style.display = 'none';
    document.getElementById('omniThreadPanel').style.display = 'block';
    document.getElementById('omniThreadTitle').innerHTML = `${escapeHtml(chatObj.title)} ${tickHtml(chatObj)}`;
    updateThreadSubtitle();

    const profLink = document.getElementById('omniProfileLink');
    if (chatObj.kind === 'dm' && chatObj.username) {
      profLink.href = `profile.html?u=${encodeURIComponent(chatObj.username)}`;
      profLink.style.display = 'inline-flex';
    } else {
      profLink.style.display = 'none';
    }

    await loadMessages();
    subscribeRealtime();
  }

  function updateThreadSubtitle() {
    const sub = document.getElementById('omniThreadSub');
    if (!sub) return;
    sub.textContent = peerTyping ? 'typing...' : activeChat.handle;
  }

  async function loadMessages() {
    const feed = document.getElementById('omniFeed');
    if (!feed) return;
    const { user, profile } = window.LinkStreamAccount?.getState?.() || {};

    if (activeChat.kind === 'saved') {
      if (!user) {
        feed.innerHTML = `<div class="omni-empty"><span>Log In karke Saved Messages use karein.</span><button type="button" class="omni-btn" onclick="LinkStreamAccount.openDrawer('signin')">Log In</button></div>`;
        return;
      }
      const notes = loadStorage(`ls_omni_saved_${user.id}`, []);
      renderBubbles(feed, notes.map(n => ({ id: n.id, sender: 'Saved', mine: true, body: n.body, time: n.time, obj: profile })));
      return;
    }

    if (activeChat.kind === 'dm') {
      if (!user) {
        feed.innerHTML = `<div class="omni-empty"><span>Log In karke DMs dekhein.</span><button type="button" class="omni-btn" onclick="LinkStreamAccount.openDrawer('signin')">Log In</button></div>`;
        return;
      }
      if (blockedIds.has(String(activeChat.id))) {
        feed.innerHTML = `<div class="omni-empty"><span style="color:#ff6b81;">Blocked user ke messages hidden hain.</span></div>`;
        return;
      }
      const { data, error } = await chatClient
        .from('direct_messages')
        .select('id, sender_id, recipient_id, body, created_at')
        .or(`and(sender_id.eq.${user.id},recipient_id.eq.${activeChat.id}),and(sender_id.eq.${activeChat.id},recipient_id.eq.${user.id})`)
        .order('created_at', { ascending: true })
        .limit(80);
      if (error) { feed.innerHTML = `<div class="omni-empty"><span style="color:#ff6b81;">${escapeHtml(error.message)}</span></div>`; return; }
      renderBubbles(feed, (data || []).map(m => ({
        id: m.id,
        sender: m.sender_id === user.id ? (profile?.username || 'You') : activeChat.title,
        mine: m.sender_id === user.id,
        body: m.body,
        time: new Date(m.created_at).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
        obj: m.sender_id === user.id ? profile : activeChat
      })));
      return;
    }

    const { data, error } = await chatClient
      .from('community_messages')
      .select('id, sender_id, body, created_at, profiles(username, display_name, is_admin, is_premium)')
      .eq('room_slug', activeChat.id)
      .order('created_at', { ascending: true })
      .limit(80);
    if (error) { feed.innerHTML = `<div class="omni-empty"><span style="color:#ff6b81;">${escapeHtml(error.message)}</span></div>`; return; }
    const rows = (data || []).filter(m => !blockedIds.has(String(m.sender_id)));
    renderBubbles(feed, rows.map(m => {
      const prof = m.profiles || {};
      return {
        id: m.id,
        sender: prof.is_admin ? 'Admin' : `@${prof.username || 'member'}`,
        mine: Boolean(user && m.sender_id === user.id),
        body: m.body,
        time: new Date(m.created_at).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
        obj: prof
      };
    }));
  }

  function renderBubbles(feed, items) {
    if (!items.length) {
      feed.innerHTML = `
        <div class="omni-empty">
          <strong>Yahan abhi koi chat nahi hai</strong>
          <span style="font-size:12px; color:var(--text-muted);">Neeche message likhkar pehli chat shuru karein.</span>
          <button type="button" class="omni-btn" onclick="document.getElementById('omniMsgInput')?.focus()">+ Pehla message likhein</button>
        </div>
      `;
      return;
    }
    feed.innerHTML = items.map(it => {
      const rx = reactionsMap[it.id] || {};
      const chips = ['👍', '❤️', '😂', '🔥'].map(emo => {
        const c = rx[emo] || 0;
        return `<button type="button" class="omni-chip" onclick="LinkStreamChats.react('${escapeHtml(it.id)}','${emo}')">${emo}${c ? ' ' + c : ''}</button>`;
      }).join('');
      const ticks = it.mine ? '<span class="omni-ticks">✓✓</span>' : '';
      return `
        <div class="omni-bubble ${it.mine ? 'mine' : ''}">
          <div class="omni-meta">
            <span><strong>${escapeHtml(it.sender)}</strong> ${tickHtml(it.obj)}</span>
            <span>${escapeHtml(it.time)}${ticks}</span>
          </div>
          <div>${escapeHtml(it.body)}</div>
          <div class="omni-actions">
            ${chips}
            <button type="button" class="omni-chip" onclick="LinkStreamChats.reply('${escapeHtml(it.sender)}','${escapeHtml(it.body.slice(0, 45))}')">↩ Reply</button>
            <button type="button" class="omni-chip" onclick="LinkStreamChats.copyText('${escapeHtml(encodeURIComponent(it.body))}')">Copy</button>
          </div>
        </div>
      `;
    }).join('');
    feed.scrollTop = feed.scrollHeight;
  }

  function react(msgId, emo) {
    if (!reactionsMap[msgId]) reactionsMap[msgId] = {};
    reactionsMap[msgId][emo] = (reactionsMap[msgId][emo] || 0) + 1;
    saveStorage('ls_omni_reactions_v1', reactionsMap);
    loadMessages();
  }

  function reply(sender, snippet) {
    replyDraft = { sender, snippet };
    document.getElementById('omniReplyText').textContent = `↩ Reply to ${sender}: ${snippet}`;
    document.getElementById('omniReplyBar').style.display = 'flex';
    document.getElementById('omniMsgInput').focus();
  }

  function copyText(encoded) {
    const text = decodeURIComponent(encoded || '');
    navigator.clipboard?.writeText?.(text).catch(() => {});
  }

  async function handleSend(e) {
    e.preventDefault();
    const { user } = window.LinkStreamAccount?.getState?.() || {};
    if (!user) return window.LinkStreamAccount?.openDrawer?.('signin');

    const input = document.getElementById('omniMsgInput');
    let text = (input.value || '').trim();
    if (!text) return;
    if (replyDraft) text = `↩ ${replyDraft.sender}: ${text}`;

    if (activeChat.kind === 'saved') {
      const notes = loadStorage(`ls_omni_saved_${user.id}`, []);
      notes.push({ id: 'saved_' + Date.now(), body: text, time: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }) });
      saveStorage(`ls_omni_saved_${user.id}`, notes);
    } else if (activeChat.kind === 'dm') {
      if (blockedIds.has(String(activeChat.id))) return;
      const { error } = await chatClient.from('direct_messages').insert([{ sender_id: user.id, recipient_id: activeChat.id, body: text }]);
      if (error) return alert('DM failed: ' + error.message);
    } else {
      const { error } = await chatClient.from('community_messages').insert([{ room_slug: activeChat.id, sender_id: user.id, body: text }]);
      if (error) return alert('Message failed: ' + error.message);
    }

    input.value = '';
    replyDraft = null;
    document.getElementById('omniReplyBar').style.display = 'none';
    loadMessages();
  }

  function subscribeRealtime() {
    if (realtimeChannel && typeof chatClient.removeChannel === 'function') {
      chatClient.removeChannel(realtimeChannel);
      realtimeChannel = null;
    }
    if (presenceChannel && typeof chatClient.removeChannel === 'function') {
      chatClient.removeChannel(presenceChannel);
      presenceChannel = null;
    }
    if (activeChat.kind === 'saved' || typeof chatClient.channel !== 'function') return;

    const table = activeChat.kind === 'dm' ? 'direct_messages' : 'community_messages';
    realtimeChannel = chatClient
      .channel(`omni_db_${activeChat.kind}_${activeChat.id}`)
      .on('postgres_changes', { event: 'INSERT', schema: 'public', table }, () => loadMessages())
      .subscribe();

    presenceChannel = chatClient
      .channel(`omni_typing_${activeChat.id}`)
      .on('broadcast', { event: 'typing' }, ({ payload }) => {
        const { user } = window.LinkStreamAccount?.getState?.() || {};
        if (!user || payload?.from === user.id || payload?.chat !== activeChat.id) return;
        peerTyping = true;
        updateThreadSubtitle();
        clearTimeout(typingTimer);
        typingTimer = setTimeout(() => { peerTyping = false; updateThreadSubtitle(); }, 1800);
      })
      .subscribe();
  }

  async function init(containerSelector = '#viewChat') {
    const container = typeof containerSelector === 'string' ? document.querySelector(containerSelector) : containerSelector;
    if (!container) return;

    reactionsMap = loadStorage('ls_omni_reactions_v1', {});
    customRooms = loadStorage('ls_omni_groups_v1', []);
    injectStylesOnce();

    if (!initialized) {
      renderShell(container);
      initialized = true;
      window.LinkStreamAccount?.subscribe?.(async () => {
        await refreshPeersAndBlocks();
        renderChatList();
        if (activeView === 'thread') loadMessages();
      });
    }

    await refreshPeersAndBlocks();
    renderChatList();
    if (activeView === 'thread') await loadMessages();

    clearInterval(pollTimer);
    pollTimer = setInterval(() => {
      if (!container.hidden && activeView === 'thread') loadMessages();
    }, 12000);
  }

  return { init, react, reply, copyText };
})();

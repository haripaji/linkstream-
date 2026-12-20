// =========================================================
// Link_Stream — Telegram-Inspired Chats System (chats.js)
// Saved Messages, DMs, Groups, Live Lounge, Reply & Reactions
// =========================================================

window.LinkStreamChats = (function () {
  const chatClient = (typeof chatDb !== 'undefined') ? chatDb : db;
  const profileClient = (typeof socialDb !== 'undefined') ? socialDb : db;

  let initialized = false;
  let activeView = 'list'; // 'list' | 'thread'
  let activeChat = { kind: 'saved', id: 'saved', title: 'Saved Messages', handle: 'Cloud Notes', is_admin: false, is_premium: false };
  let chatFilter = 'all'; // 'all' | 'dms' | 'groups'
  let searchQuery = '';
  let replyDraft = null;
  let peersCache = [];
  let blockedIds = new Set();
  let reactionsMap = {};
  let realtimeChannel = null;
  let pollTimer = null;

  const GROUPS = [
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

  function loadLocalReactions() {
    try {
      reactionsMap = JSON.parse(localStorage.getItem('ls_tg_reactions_v1') || '{}') || {};
    } catch (_) {
      reactionsMap = {};
    }
  }

  function saveLocalReactions() {
    try {
      localStorage.setItem('ls_tg_reactions_v1', JSON.stringify(reactionsMap));
    } catch (_) {}
  }

  function loadSavedNotes(userId) {
    try {
      return JSON.parse(localStorage.getItem(`ls_tg_saved_${userId}`) || '[]') || [];
    } catch (_) {
      return [];
    }
  }

  function saveSavedNotes(userId, list) {
    try {
      localStorage.setItem(`ls_tg_saved_${userId}`, JSON.stringify(list));
    } catch (_) {}
  }

  function injectStylesOnce() {
    if (document.getElementById('lsTgChatStyles')) return;
    const style = document.createElement('style');
    style.id = 'lsTgChatStyles';
    style.textContent = `
      .tg-shell { max-width: 780px; margin: 10px auto 22px; padding: 0 12px; }
      .tg-card { background: var(--bg-surface); border: 1px solid var(--border-color); border-radius: var(--radius-lg); overflow: hidden; }
      .tg-top-bar { display: flex; align-items: center; gap: 8px; padding: 10px 12px; border-bottom: 1px solid var(--border-color); background: var(--bg-card); }
      .tg-search { flex: 1; padding: 8px 12px; border-radius: var(--radius-pill); border: 1px solid var(--border-color); background: var(--bg-input); color: var(--text-main); font-size: 13px; outline: none; }
      .tg-filters { display: flex; gap: 6px; padding: 8px 12px; border-bottom: 1px solid var(--border-color); overflow-x: auto; scrollbar-width: none; }
      .tg-filters::-webkit-scrollbar { display: none; }
      .tg-chat-list { max-height: 460px; overflow-y: auto; }
      .tg-chat-row { display: flex; align-items: center; gap: 11px; padding: 11px 14px; border-bottom: 1px solid var(--border-color); cursor: pointer; }
      .tg-chat-row:hover { background: var(--bg-card); }
      .tg-avatar { width: 44px; height: 44px; border-radius: 50%; background: var(--accent); color: #fff; display: flex; align-items: center; justify-content: center; font-weight: 800; font-size: 15px; flex-shrink: 0; }
      .tg-avatar.saved { background: linear-gradient(135deg, #2563eb, #06b6d4); }
      .tg-avatar.group { background: linear-gradient(135deg, #7c3aed, #ec4899); }
      .tg-row-main { flex: 1; min-width: 0; }
      .tg-row-top { display: flex; justify-content: space-between; align-items: center; gap: 8px; }
      .tg-row-name { font-size: 14px; font-weight: 700; display: inline-flex; align-items: center; gap: 4px; }
      .tg-row-sub { font-size: 12px; color: var(--text-muted); white-space: nowrap; overflow: hidden; text-overflow: ellipsis; margin-top: 2px; }
      .tg-thread-head { display: flex; align-items: center; gap: 10px; padding: 10px 12px; border-bottom: 1px solid var(--border-color); background: var(--bg-card); }
      .tg-back-btn { border: 1px solid var(--border-color); background: var(--bg-surface); color: var(--text-main); border-radius: var(--radius-pill); padding: 6px 11px; font-size: 12px; font-weight: 700; cursor: pointer; }
      .tg-messages { display: flex; flex-direction: column; gap: 8px; min-height: 280px; max-height: 410px; overflow-y: auto; padding: 12px; background: var(--bg-main); }
      .tg-bubble { max-width: 84%; padding: 9px 12px; border-radius: 14px; background: var(--bg-surface); border: 1px solid var(--border-color); font-size: 13px; }
      .tg-bubble.mine { align-self: flex-end; background: rgba(255, 71, 87, 0.18); border-color: rgba(255, 71, 87, 0.45); }
      .tg-reply-quote { font-size: 11px; padding: 5px 8px; border-left: 2px solid var(--accent); background: var(--bg-card); border-radius: 6px; margin-bottom: 5px; color: var(--text-muted); }
      .tg-meta { font-size: 10px; color: var(--text-muted); display: flex; justify-content: space-between; align-items: center; gap: 8px; margin-bottom: 3px; }
      .tg-actions-bar { display: flex; gap: 6px; margin-top: 5px; flex-wrap: wrap; }
      .tg-chip-btn { border: 1px solid var(--border-color); background: var(--bg-card); color: var(--text-main); border-radius: var(--radius-pill); padding: 2px 7px; font-size: 11px; cursor: pointer; }
      .tg-reply-banner { display: none; justify-content: space-between; align-items: center; padding: 7px 12px; background: var(--bg-card); border-top: 1px solid var(--border-color); font-size: 12px; }
      .tg-composer { display: flex; gap: 8px; padding: 10px 12px; border-top: 1px solid var(--border-color); background: var(--bg-surface); }
      .tg-composer input { flex: 1; padding: 10px 14px; border-radius: var(--radius-pill); border: 1px solid var(--border-color); background: var(--bg-input); color: var(--text-main); font-size: 13px; outline: none; }
      .tg-send-btn { width: 42px; height: 42px; border-radius: 50%; border: none; background: var(--accent); color: #fff; font-size: 16px; font-weight: 800; cursor: pointer; flex-shrink: 0; }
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
      <div class="tg-shell">
        <div class="tg-card">
          <div id="tgListPanel">
            <div class="tg-top-bar">
              <strong style="font-size:14px;">✈️ Chats</strong>
              <input type="search" class="tg-search" id="tgSearchInput" placeholder="Search chats or @username..." />
            </div>
            <div class="tg-filters" id="tgFilterBar">
              <button type="button" class="tab-btn active" data-filter="all">All</button>
              <button type="button" class="tab-btn" data-filter="dms">Direct</button>
              <button type="button" class="tab-btn" data-filter="groups">Groups & Live</button>
            </div>
            <div class="tg-chat-list" id="tgChatList">Loading chats...</div>
          </div>

          <div id="tgThreadPanel" style="display:none;">
            <div class="tg-thread-head">
              <button type="button" class="tg-back-btn" id="tgBackToList">← Chats</button>
              <div style="min-width:0; flex:1;">
                <div id="tgThreadTitle" style="font-size:14px; font-weight:800;">Saved Messages</div>
                <div id="tgThreadSub" style="font-size:11px; color:var(--text-muted);">Cloud Notes</div>
              </div>
            </div>
            <div class="tg-messages" id="tgMessagesFeed"></div>
            <div class="tg-reply-banner" id="tgReplyBanner">
              <span id="tgReplyPreview">Replying...</span>
              <button type="button" class="drawer-close" id="tgCancelReply">✕</button>
            </div>
            <form class="tg-composer" id="tgComposerForm">
              <input type="text" id="tgMsgInput" placeholder="Message..." maxlength="2000" required />
              <button type="submit" class="tg-send-btn" aria-label="Send">➤</button>
            </form>
          </div>
        </div>
      </div>
    `;

    document.getElementById('tgSearchInput').addEventListener('input', (e) => {
      searchQuery = e.target.value.trim().toLowerCase();
      renderChatList();
    });

    document.getElementById('tgFilterBar').addEventListener('click', (e) => {
      const btn = e.target.closest('.tab-btn');
      if (!btn) return;
      chatFilter = btn.dataset.filter;
      document.querySelectorAll('#tgFilterBar .tab-btn').forEach(b => b.classList.toggle('active', b === btn));
      renderChatList();
    });

    document.getElementById('tgBackToList').addEventListener('click', () => {
      activeView = 'list';
      replyDraft = null;
      document.getElementById('tgReplyBanner').style.display = 'none';
      document.getElementById('tgThreadPanel').style.display = 'none';
      document.getElementById('tgListPanel').style.display = 'block';
    });

    document.getElementById('tgCancelReply').addEventListener('click', () => {
      replyDraft = null;
      document.getElementById('tgReplyBanner').style.display = 'none';
    });

    document.getElementById('tgComposerForm').addEventListener('submit', handleSend);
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
      .limit(40);
    peersCache = (profiles || []).filter(p => !user || p.id !== user.id);
  }

  function renderChatList() {
    const listEl = document.getElementById('tgChatList');
    if (!listEl) return;
    const { user } = window.LinkStreamAccount?.getState?.() || {};

    const rows = [];

    if (chatFilter === 'all' || chatFilter === 'groups') {
      GROUPS.forEach(g => {
        rows.push({
          kind: 'group',
          id: g.id,
          title: g.title,
          handle: g.handle,
          avatarClass: 'group',
          avatarText: g.badge,
          is_admin: false,
          is_premium: false
        });
      });
    }

    if (user && (chatFilter === 'all' || chatFilter === 'dms')) {
      rows.unshift({
        kind: 'saved',
        id: 'saved',
        title: 'Saved Messages',
        handle: 'Personal bookmarks & notes',
        avatarClass: 'saved',
        avatarText: '🔖',
        is_admin: false,
        is_premium: false
      });

      peersCache.forEach(p => {
        const blocked = blockedIds.has(String(p.id));
        rows.push({
          kind: 'dm',
          id: p.id,
          title: p.is_admin ? 'Admin' : `@${p.username}`,
          handle: blocked ? 'Blocked user' : `@${p.username}`,
          avatarClass: '',
          avatarText: (p.username || 'U')[0].toUpperCase(),
          is_admin: Boolean(p.is_admin),
          is_premium: Boolean(p.is_premium)
        });
      });
    }

    const filtered = rows.filter(r =>
      !searchQuery ||
      r.title.toLowerCase().includes(searchQuery) ||
      r.handle.toLowerCase().includes(searchQuery)
    );

    const authHint = !user
      ? `<div style="padding:10px 14px; font-size:12px; color:var(--text-muted); border-bottom:1px solid var(--border-color);">
           Direct Messages & Saved Messages ke liye <button type="button" class="signin-btn" style="padding:4px 10px; font-size:11px;" onclick="LinkStreamAccount.openDrawer('signin')">Log In</button>
         </div>`
      : '';

    listEl.innerHTML = authHint + (filtered.length
      ? filtered.map((r, idx) => `
          <div class="tg-chat-row" data-idx="${idx}">
            <div class="tg-avatar ${r.avatarClass}">${escapeHtml(r.avatarText)}</div>
            <div class="tg-row-main">
              <div class="tg-row-top">
                <span class="tg-row-name">${escapeHtml(r.title)} ${tickHtml(r)}</span>
                <span style="font-size:10px; color:var(--text-muted);">${r.kind.toUpperCase()}</span>
              </div>
              <div class="tg-row-sub">${escapeHtml(r.handle)}</div>
            </div>
          </div>
        `).join('')
      : `<div style="padding:18px; text-align:center; color:var(--text-muted); font-size:13px;">Koi chat nahi mili.</div>`);

    listEl.querySelectorAll('.tg-chat-row').forEach((el, idx) => {
      el.addEventListener('click', () => openThread(filtered[idx]));
    });
  }

  async function openThread(chatObj) {
    activeChat = chatObj;
    activeView = 'thread';
    replyDraft = null;
    document.getElementById('tgReplyBanner').style.display = 'none';
    document.getElementById('tgListPanel').style.display = 'none';
    document.getElementById('tgThreadPanel').style.display = 'block';
    document.getElementById('tgThreadTitle').innerHTML = `${escapeHtml(chatObj.title)} ${tickHtml(chatObj)}`;
    document.getElementById('tgThreadSub').textContent = chatObj.handle;

    await loadMessages();
    subscribeRealtime();
  }

  function parseReplyPrefix(rawText) {
    const match = String(rawText || '').match(/^↩\s*([^:]+):\s*([\s\S]*)$/);
    if (!match) return { reply: null, text: rawText || '' };
    return { reply: `${match[1]}: ${match[2].slice(0, 60)}`, text: rawText };
  }

  async function loadMessages() {
    const feed = document.getElementById('tgMessagesFeed');
    if (!feed) return;
    const { user, profile } = window.LinkStreamAccount?.getState?.() || {};

    if (activeChat.kind === 'saved') {
      if (!user) {
        feed.innerHTML = `<p style="color:var(--text-muted); font-size:13px;">Log In karke Saved Messages use karein.</p>`;
        return;
      }
      const notes = loadSavedNotes(user.id);
      renderBubbles(feed, notes.map(n => ({
        id: n.id,
        senderName: 'Saved',
        mine: true,
        body: n.body,
        time: n.time,
        obj: profile
      })));
      return;
    }

    if (activeChat.kind === 'dm') {
      if (!user) {
        feed.innerHTML = `<p style="color:var(--text-muted); font-size:13px;">Log In karke DMs padhein.</p>`;
        return;
      }
      if (blockedIds.has(String(activeChat.id))) {
        feed.innerHTML = `<p style="color:#ff6b81; font-size:13px;">Blocked user ke messages hidden hain.</p>`;
        return;
      }
      const { data, error } = await chatClient
        .from('direct_messages')
        .select('id, sender_id, recipient_id, body, created_at')
        .or(`and(sender_id.eq.${user.id},recipient_id.eq.${activeChat.id}),and(sender_id.eq.${activeChat.id},recipient_id.eq.${user.id})`)
        .order('created_at', { ascending: true })
        .limit(80);

      if (error) {
        feed.innerHTML = `<p style="color:#ff6b81; font-size:12px;">${escapeHtml(error.message)}</p>`;
        return;
      }
      renderBubbles(feed, (data || []).map(m => {
        const mine = m.sender_id === user.id;
        return {
          id: m.id,
          senderName: mine ? (profile?.username || 'You') : activeChat.title,
          mine,
          body: m.body,
          time: new Date(m.created_at).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
          obj: mine ? profile : activeChat
        };
      }));
      return;
    }

    // Group / Live Room
    const { data, error } = await chatClient
      .from('community_messages')
      .select('id, sender_id, body, created_at, profiles(username, display_name, is_admin, is_premium)')
      .eq('room_slug', activeChat.id)
      .order('created_at', { ascending: true })
      .limit(80);

    if (error) {
      feed.innerHTML = `<p style="color:#ff6b81; font-size:12px;">${escapeHtml(error.message)}</p>`;
      return;
    }
    const rows = (data || []).filter(m => !blockedIds.has(String(m.sender_id)));
    renderBubbles(feed, rows.map(m => {
      const prof = m.profiles || {};
      return {
        id: m.id,
        senderName: prof.is_admin ? 'Admin' : `@${prof.username || 'member'}`,
        mine: Boolean(user && m.sender_id === user.id),
        body: m.body,
        time: new Date(m.created_at).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
        obj: prof
      };
    }));
  }

  function renderBubbles(feed, items) {
    if (!items.length) {
      feed.innerHTML = `<p style="color:var(--text-muted); font-size:13px; margin:auto;">Abhi koi message nahi hai. Pehla message bhejein!</p>`;
      return;
    }
    feed.innerHTML = items.map(item => {
      const msgRx = reactionsMap[item.id] || {};
      const chips = ['👍', '❤️', '🔥'].map(emo => {
        const cnt = msgRx[emo] || 0;
        return `<button type="button" class="tg-chip-btn" onclick="LinkStreamChats.toggleReaction('${escapeHtml(item.id)}','${emo}')">${emo}${cnt ? ' ' + cnt : ''}</button>`;
      }).join('');

      return `
        <div class="tg-bubble ${item.mine ? 'mine' : ''}">
          <div class="tg-meta">
            <span><strong>${escapeHtml(item.senderName)}</strong> ${tickHtml(item.obj)}</span>
            <span>${escapeHtml(item.time)}</span>
          </div>
          <div>${escapeHtml(item.body)}</div>
          <div class="tg-actions-bar">
            ${chips}
            <button type="button" class="tg-chip-btn" onclick="LinkStreamChats.setReply('${escapeHtml(item.senderName)}','${escapeHtml(item.body.slice(0, 50))}')">↩ Reply</button>
          </div>
        </div>
      `;
    }).join('');
    feed.scrollTop = feed.scrollHeight;
  }

  function toggleReaction(msgId, emoji) {
    if (!reactionsMap[msgId]) reactionsMap[msgId] = {};
    reactionsMap[msgId][emoji] = (reactionsMap[msgId][emoji] || 0) + 1;
    saveLocalReactions();
    loadMessages();
  }

  function setReply(sender, snippet) {
    replyDraft = { sender, snippet };
    const banner = document.getElementById('tgReplyBanner');
    document.getElementById('tgReplyPreview').textContent = `↩ Reply to ${sender}: ${snippet}`;
    banner.style.display = 'flex';
    document.getElementById('tgMsgInput').focus();
  }

  async function handleSend(e) {
    e.preventDefault();
    const { user } = window.LinkStreamAccount?.getState?.() || {};
    if (!user) return window.LinkStreamAccount?.openDrawer?.('signin');

    const input = document.getElementById('tgMsgInput');
    let text = (input.value || '').trim();
    if (!text) return;

    if (replyDraft) {
      text = `↩ ${replyDraft.sender} (${replyDraft.snippet}): ${text}`;
    }

    if (activeChat.kind === 'saved') {
      const notes = loadSavedNotes(user.id);
      notes.push({
        id: 'saved_' + Date.now(),
        body: text,
        time: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })
      });
      saveSavedNotes(user.id, notes);
      input.value = '';
      replyDraft = null;
      document.getElementById('tgReplyBanner').style.display = 'none';
      loadMessages();
      return;
    }

    if (activeChat.kind === 'dm') {
      if (blockedIds.has(String(activeChat.id))) return;
      const { error } = await chatClient.from('direct_messages').insert([{
        sender_id: user.id,
        recipient_id: activeChat.id,
        body: text
      }]);
      if (error) return alert('DM failed: ' + error.message);
    } else {
      const { error } = await chatClient.from('community_messages').insert([{
        room_slug: activeChat.id,
        sender_id: user.id,
        body: text
      }]);
      if (error) return alert('Message failed: ' + error.message);
    }

    input.value = '';
    replyDraft = null;
    document.getElementById('tgReplyBanner').style.display = 'none';
    loadMessages();
  }

  function subscribeRealtime() {
    if (realtimeChannel && typeof chatClient.removeChannel === 'function') {
      chatClient.removeChannel(realtimeChannel);
      realtimeChannel = null;
    }
    if (activeChat.kind === 'saved' || typeof chatClient.channel !== 'function') return;
    const table = activeChat.kind === 'dm' ? 'direct_messages' : 'community_messages';
    realtimeChannel = chatClient
      .channel(`tg_${activeChat.kind}_${activeChat.id}`)
      .on('postgres_changes', { event: 'INSERT', schema: 'public', table }, () => loadMessages())
      .subscribe();
  }

  async function init(containerSelector = '#viewChat') {
    const container = typeof containerSelector === 'string'
      ? document.querySelector(containerSelector)
      : containerSelector;
    if (!container) return;

    loadLocalReactions();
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

  return { init, toggleReaction, setReply };
})();

/**
 * Link_Stream — Auth, Instagram @username, Red Tick, Settings & Personal Dashboard (account.js)
 */
window.LinkStreamAccount = (function () {
  const SITE_URL = (window.LS_CONFIG && window.LS_CONFIG.SITE_URL) || 'https://haripaji.github.io/linkstream-/';
  let state = { user: null, profile: null };
  const listeners = new Set();

  function getState() {
    return state;
  }

  function setState(next) {
    state = { ...state, ...next };
    updateHeaderAuthUI();
    listeners.forEach((fn) => {
      try { fn(state); } catch (_) {}
    });
  }

  function subscribe(fn) {
    listeners.add(fn);
    return () => listeners.delete(fn);
  }

  function escapeHtml(str) {
    return String(str || '')
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;');
  }

  // 1. Instagram-Style Username Validator
  function validateInstagramUsername(raw, isAdmin = false) {
    const clean = String(raw || '').trim().toLowerCase().replace(/^@+/, '');
    if (clean.length < 3 || clean.length > 30) {
      return { valid: false, clean, message: 'Username 3 se 30 characters ka hona chahiye.' };
    }
    if (!/^[a-z0-9._]+$/.test(clean)) {
      return { valid: false, clean, message: 'Sirf a-z, 0-9, dot (.) aur underscore (_) allowed hain.' };
    }
    if (clean.startsWith('.') || clean.endsWith('.') || clean.includes('..')) {
      return { valid: false, clean, message: 'Dot (.) shuru/aakhir mein ya lagatar (..) nahi ho sakta.' };
    }
    const reserved = ['admin', 'administrator', 'linkstream', 'support', 'official', 'verified'];
    if (!isAdmin && (reserved.includes(clean) || /^admin/i.test(clean))) {
      return { valid: false, clean, message: 'Yeh @username reserved hai.' };
    }
    return { valid: true, clean, message: `@${clean} available hai!` };
  }

  // 2. Render Name + Red Tick (Admin) / Blue Tick (Future Premium)
  function renderIdentityBadge(profile) {
    if (!profile) return 'Guest';
    const label = profile.is_admin ? 'Admin' : escapeHtml(profile.display_name || profile.username);
    let tick = '';
    if (profile.is_admin || profile.badge_type === 'red') {
      tick = `<span class="ls-tick ls-tick-red" title="Verified Admin">✓</span>`;
    } else if (profile.is_premium && profile.badge_type === 'blue') {
      tick = `<span class="ls-tick ls-tick-blue" title="Premium Verified">✓</span>`;
    }
    return `<span class="ls-identity">${label}${tick}</span>`;
  }

  // 3. Google OAuth Sign-In
  async function signInWithGoogle() {
    const client = window.authDb || window.db;
    const { error } = await client.auth.signInWithOAuth({
      provider: 'google',
      options: {
        redirectTo: SITE_URL,
        queryParams: { prompt: 'select_account' }
      }
    });
    if (error) alert('Google Sign-In error: ' + error.message);
  }

  // 4. Email OR Username Login
  async function loginWithEmailOrUsername(identifier, password) {
    const client = window.authDb || window.db;
    let email = identifier.trim();
    if (!email.includes('@')) {
      const { data: resolvedEmail, error: rpcErr } = await db.rpc('get_email_by_username', {
        p_username: email.replace(/^@/, '')
      });
      if (rpcErr || !resolvedEmail) throw new Error('Username nahi mila.');
      email = resolvedEmail;
    }
    const { error } = await client.auth.signInWithPassword({ email, password });
    if (error) throw error;
  }

  // 5. Email + Instagram Username Sign-Up
  async function signUpWithEmail({ email, username, displayName, password }) {
    const client = window.authDb || window.db;
    const check = validateInstagramUsername(username, false);
    if (!check.valid) throw new Error(check.message);

    const { data: taken } = await db.from('profiles').select('id').eq('username', check.clean).maybeSingle();
    if (taken) throw new Error(`@${check.clean} pehle se liya ja chuka hai.`);

    const { data, error } = await client.auth.signUp({
      email: email.trim(),
      password,
      options: {
        data: { full_name: displayName.trim(), chosen_username: check.clean }
      }
    });
    if (error) throw error;
    if (data?.user) {
      await ensureUserProfile(data.user, check.clean, displayName.trim());
    }
  }

  // 6. Auto-Create Safe Profile on First Login
  async function ensureUserProfile(authUser, preferredUsername = null, preferredName = null) {
    if (!authUser) return null;
    const { data: existing } = await db.from('profiles').select('*').eq('id', authUser.id).maybeSingle();
    if (existing) return existing;

    const meta = authUser.user_metadata || {};
    const rawName = (preferredName || meta.full_name || meta.name || authUser.email.split('@')[0] || 'user').trim();
    const blocked = /^admin/i.test(rawName);
    const safeDisplay = blocked ? 'StreamUser' : rawName.slice(0, 30);

    const baseHandle = (preferredUsername || meta.chosen_username || rawName)
      .toLowerCase()
      .replace(/[^a-z0-9._]/g, '')
      .replace(/\.{2,}/g, '.')
      .replace(/^\.+|\.+$/g, '')
      .replace(/^admin.*/i, 'user') || 'user';

    const uniqueUsername = preferredUsername
      ? baseHandle
      : `${baseHandle.slice(0, 18)}_${authUser.id.slice(0, 5)}`;

    const newProfile = {
      id: authUser.id,
      username: uniqueUsername,
      display_name: safeDisplay,
      bio: '',
      avatar_url: meta.avatar_url || meta.picture || '',
      is_admin: false,
      is_premium: false,
      badge_type: 'none',
      social_goals: []
    };

    const { data: created } = await db.from('profiles').insert([newProfile]).select().single();
    return created || newProfile;
  }

  // 7. Check Username Availability Live
  async function checkUsernameAvailability(raw) {
    const isAdmin = Boolean(state.profile?.is_admin);
    const check = validateInstagramUsername(raw, isAdmin);
    if (!check.valid) return { available: false, clean: check.clean, message: check.message };

    const { data } = await db.from('profiles').select('id').eq('username', check.clean).maybeSingle();
    if (data && data.id !== state.user?.id) {
      return { available: false, clean: check.clean, message: `@${check.clean} pehle se liya ja chuka hai.` };
    }
    return { available: true, clean: check.clean, message: `@${check.clean} available hai!` };
  }

  // 8. Save Updated Profile
  async function updateProfile({ displayName, username, bio }) {
    if (!state.user) throw new Error('Pehle sign in karein.');
    const isAdmin = Boolean(state.profile?.is_admin);
    const check = await checkUsernameAvailability(username);
    if (!check.available) throw new Error(check.message);

    const cleanDisplay = String(displayName || '').trim().slice(0, 30);
    if (!cleanDisplay) throw new Error('Display Name zaroori hai.');
    if (!isAdmin && /^admin/i.test(cleanDisplay)) {
      throw new Error('Display Name "Admin" se shuru nahi ho sakta.');
    }

    const { data, error } = await db
      .from('profiles')
      .update({
        username: check.clean,
        display_name: isAdmin ? 'Admin' : cleanDisplay,
        bio: String(bio || '').trim().slice(0, 140),
        badge_type: isAdmin ? 'red' : (state.profile?.is_premium ? 'blue' : 'none'),
        updated_at: new Date().toISOString()
      })
      .eq('id', state.user.id)
      .select()
      .single();

    if (error) throw error;
    setState({ profile: data });
    return data;
  }

  // 9. Theme Switcher (Dark / Light / System)
  function applyTheme(mode) {
    const chosen = mode || localStorage.getItem('ls_theme') || 'system';
    localStorage.setItem('ls_theme', chosen);
    if (chosen === 'system') {
      const dark = window.matchMedia('(prefers-color-scheme: dark)').matches;
      document.documentElement.setAttribute('data-theme', dark ? 'dark' : 'light');
    } else {
      document.documentElement.setAttribute('data-theme', chosen);
    }
    document.querySelectorAll('[data-theme-opt]').forEach((el) => {
      el.classList.toggle('active', el.getAttribute('data-theme-opt') === chosen);
    });
  }

  // 10. Personal Creator Progress Dashboard
  async function renderPersonalDashboard() {
    const box = document.getElementById('personalDashboardBody');
    if (!box) return;

    if (!state.user || !state.profile) {
      box.innerHTML = `<p class="ls-muted">Apna Personal Progress Dashboard dekhne ke liye Google ya Email se sign in karein.</p>`;
      return;
    }

    const [{ count: likesCount }, { count: commentsCount }] = await Promise.all([
      db.from('video_likes').select('*', { count: 'exact', head: true }).eq('user_id', state.user.id),
      db.from('comments').select('*', { count: 'exact', head: true }).eq('user_id', state.user.id)
    ]);

    const goals = Array.isArray(state.profile.social_goals) ? state.profile.social_goals : [];

    box.innerHTML = `
      <div class="ls-dash-top">
        <div>
          <div class="ls-dash-name">${renderIdentityBadge(state.profile)}</div>
          <span class="ls-handle-text">@${escapeHtml(state.profile.username)}</span>
        </div>
        <span class="ls-plan-chip">
          ${state.profile.is_admin ? 'Admin (Red Tick)' : (state.profile.is_premium ? 'Premium (Blue Tick)' : 'Free User • Tick: Premium Only')}
        </span>
      </div>

      <div class="ls-stats-row">
        <div class="ls-stat-card"><strong>${likesCount || 0}</strong><span>Liked Videos</span></div>
        <div class="ls-stat-card"><strong>${commentsCount || 0}</strong><span>Comments</span></div>
        <div class="ls-stat-card"><strong>${goals.length}</strong><span>Tracked Platforms</span></div>
      </div>

      <div class="ls-goals-wrap">
        <div class="ls-goals-head">
          <strong>Creator Progress Tracker (YouTube / Social)</strong>
          <button type="button" class="ls-small-btn" onclick="LinkStreamAccount.addGoal()">+ Add Goal</button>
        </div>
        ${goals.length ? goals.map((g, idx) => {
          const pct = Math.min(100, Math.round(((Number(g.current) || 0) / Math.max(1, Number(g.target) || 1)) * 100));
          return `
            <div class="ls-goal-item">
              <div class="ls-goal-info">
                <span><strong>${escapeHtml(g.platform)}</strong> (${escapeHtml(g.handle)})</span>
                <span>${g.current} / ${g.target} (${pct}%)</span>
              </div>
              <div class="ls-bar"><div class="ls-bar-fill" style="width:${pct}%"></div></div>
              <div class="ls-goal-btns">
                <button type="button" onclick="LinkStreamAccount.updateGoal(${idx})">Update</button>
                <button type="button" onclick="LinkStreamAccount.removeGoal(${idx})">Remove</button>
              </div>
            </div>
          `;
        }).join('') : `<p class="ls-muted">YouTube, Instagram ya X ka follower/subscriber goal jodkar apni growth naapein.</p>`}
      </div>
    `;
  }

  async function addGoal() {
    if (!state.user || !state.profile) return;
    const platform = prompt('Platform ka naam (e.g. YouTube, Instagram, X):');
    if (!platform) return;
    const handle = prompt('Channel / Profile @handle:') || '';
    const current = Number(prompt('Current Subscribers / Followers:') || 0);
    const target = Number(prompt('Target Goal:') || 1000);

    const goals = [...(state.profile.social_goals || []), {
      platform: platform.trim(),
      handle: handle.trim(),
      current,
      target
    }];

    const { data } = await db.from('profiles').update({ social_goals: goals }).eq('id', state.user.id).select().single();
    if (data) {
      setState({ profile: data });
      renderPersonalDashboard();
    }
  }

  async function updateGoal(idx) {
    const goals = [...(state.profile?.social_goals || [])];
    if (!goals[idx]) return;
    const val = Number(prompt(`${goals[idx].platform} ka naya count:`, goals[idx].current));
    if (Number.isNaN(val)) return;
    goals[idx].current = val;
    const { data } = await db.from('profiles').update({ social_goals: goals }).eq('id', state.user.id).select().single();
    if (data) {
      setState({ profile: data });
      renderPersonalDashboard();
    }
  }

  async function removeGoal(idx) {
    const goals = [...(state.profile?.social_goals || [])];
    goals.splice(idx, 1);
    const { data } = await db.from('profiles').update({ social_goals: goals }).eq('id', state.user.id).select().single();
    if (data) {
      setState({ profile: data });
      renderPersonalDashboard();
    }
  }

  // 11. Header & Settings Profile Sync
  function updateHeaderAuthUI() {
    const authBtn = document.getElementById('headerAuthBtn');
    const adminLink = document.getElementById('headerAdminBtn');
    const settingsProfileBox = document.getElementById('settingsProfileBox');

    if (state.user && state.profile) {
      if (authBtn) {
        authBtn.innerHTML = `${renderIdentityBadge(state.profile)} <small>@${escapeHtml(state.profile.username)}</small>`;
        authBtn.onclick = () => openSettingsModal();
      }
      if (adminLink) {
        adminLink.style.display = state.profile.is_admin ? 'inline-flex' : 'none';
      }
      if (settingsProfileBox) {
        settingsProfileBox.innerHTML = `
          <div class="ls-settings-user">
            <img src="${escapeHtml(state.profile.avatar_url || './logo.png')}" alt="Avatar">
            <div>
              <div>${renderIdentityBadge(state.profile)}</div>
              <div class="ls-handle-text">@${escapeHtml(state.profile.username)}</div>
              <p class="ls-muted">${escapeHtml(state.profile.bio || 'No bio added yet.')}</p>
            </div>
          </div>
          <div class="ls-settings-profile-actions">
            <button type="button" class="ls-primary-btn" onclick="LinkStreamAccount.openManageProfile()">Manage Profile</button>
            <button type="button" class="ls-danger-btn" onclick="LinkStreamAccount.signOut()">Log Out</button>
          </div>
        `;
      }
    } else {
      if (authBtn) {
        authBtn.textContent = 'Sign In';
        authBtn.onclick = () => document.getElementById('authModal')?.classList.add('active');
      }
      if (adminLink) adminLink.style.display = 'none';
      if (settingsProfileBox) {
        settingsProfileBox.innerHTML = `
          <p class="ls-muted">Aap abhi Guest mode mein hain.</p>
          <button type="button" class="ls-primary-btn" onclick="document.getElementById('settingsModal').classList.remove('active'); document.getElementById('authModal').classList.add('active');">
            Sign In / Create Account
          </button>
        `;
      }
    }
  }

  function openSettingsModal() {
    updateHeaderAuthUI();
    renderPersonalDashboard();
    document.getElementById('settingsModal')?.classList.add('active');
  }

  function openManageProfile() {
    if (!state.user || !state.profile) return;
    document.getElementById('settingsModal')?.classList.remove('active');
    document.getElementById('mpDisplayName').value = state.profile.display_name || '';
    document.getElementById('mpUsername').value = state.profile.username || '';
    document.getElementById('mpBio').value = state.profile.bio || '';
    document.getElementById('mpUsernameStatus').textContent = `@${state.profile.username}`;
    document.getElementById('manageProfileModal')?.classList.add('active');
  }

  async function signOut() {
    const client = window.authDb || window.db;
    await client.auth.signOut();
    document.getElementById('settingsModal')?.classList.remove('active');
  }

  // Auth Session Listener
  const authClient = window.authDb || window.db;
  authClient.auth.onAuthStateChange(async (event, session) => {
    if ((event === 'SIGNED_IN' || event === 'INITIAL_SESSION') && session?.user) {
      const profile = await ensureUserProfile(session.user);
      setState({ user: session.user, profile });
      document.getElementById('authModal')?.classList.remove('active');
      if (window.location.hash.includes('access_token') || window.location.search.includes('code=')) {
        window.history.replaceState({}, document.title, window.location.pathname);
      }
    } else if (event === 'SIGNED_OUT') {
      setState({ user: null, profile: null });
    }
  });

  document.addEventListener('DOMContentLoaded', () => {
    applyTheme();
    window.matchMedia('(prefers-color-scheme: dark)').addEventListener('change', () => {
      if ((localStorage.getItem('ls_theme') || 'system') === 'system') applyTheme('system');
    });
  });

  return {
    getState,
    setState,
    subscribe,
    renderIdentityBadge,
    signInWithGoogle,
    loginWithEmailOrUsername,
    signUpWithEmail,
    checkUsernameAvailability,
    updateProfile,
    applyTheme,
    openSettingsModal,
    openManageProfile,
    addGoal,
    updateGoal,
    removeGoal,
    signOut
  };
})();

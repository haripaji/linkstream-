// =========================================================
// Link_Stream Account Center & Auth Module (account.js)
// =========================================================

window.LinkStreamAccount = (function () {
  let currentUser = null;
  let currentProfile = null;
  let authMode = 'signin';
  let onAuthUpdateCallback = null;

  // 1. Slide-In Drawer HTML & CSS Inject Karein (Taaki index.html clean rahe)
  function injectAccountUI() {
    const style = document.createElement('style');
    style.textContent = `
      .drawer-backdrop { position: fixed; inset: 0; background: rgba(0,0,0,0.65); z-index: 450; display: none; }
      .side-drawer { position: fixed; top: 0; right: -400px; width: 100%; max-width: 360px; height: 100dvh; background: #16161a; border-left: 1px solid #2a2a30; z-index: 500; transition: right 0.28s ease; display: flex; flex-direction: column; box-sizing: border-box; overflow-y: auto; }
      .side-drawer.open { right: 0; }
      .drawer-header { display: flex; justify-content: space-between; align-items: center; padding: 16px 20px; border-bottom: 1px solid #26262c; }
      .drawer-header h3 { margin: 0; font-size: 17px; color: #fff; }
      .drawer-close-btn { background: #24242a; border: none; color: #ccc; width: 30px; height: 30px; border-radius: 50%; font-size: 16px; cursor: pointer; }
      .drawer-body { padding: 20px; flex: 1; }
      .auth-tabs { display: flex; gap: 8px; margin-bottom: 16px; background: #1f1f24; padding: 4px; border-radius: 10px; }
      .auth-tab { flex: 1; background: none; border: none; color: #999; font-size: 13px; font-weight: bold; cursor: pointer; padding: 8px; border-radius: 8px; }
      .auth-tab.active { background: #ff4757; color: #fff; }
      .drawer-input { width: 100%; padding: 11px 13px; margin-bottom: 12px; border-radius: 8px; border: 1px solid #2f2f37; background: #202026; color: #fff; font-size: 14px; box-sizing: border-box; outline: none; }
      .drawer-input:focus { border-color: #ff4757; }
      .drawer-input:disabled { opacity: 0.6; cursor: not-allowed; }
      .drawer-label { display: block; font-size: 12px; color: #999; margin-bottom: 5px; }
      .drawer-primary-btn { width: 100%; padding: 11px; background: #ff4757; color: #fff; border: none; border-radius: 8px; font-size: 14px; font-weight: bold; cursor: pointer; margin-top: 4px; }
      .drawer-primary-btn:hover { background: #ff6b81; }
      .drawer-secondary-btn { width: 100%; padding: 10px; background: #24242b; color: #fff; border: 1px solid #35353f; border-radius: 8px; font-size: 13px; font-weight: bold; cursor: pointer; margin-top: 10px; text-decoration: none; display: block; text-align: center; box-sizing: border-box; }
      .drawer-secondary-btn:hover { border-color: #ff4757; }
      .drawer-msg { font-size: 13px; text-align: center; margin-top: 10px; min-height: 18px; }
      .ac-profile-top { display: flex; align-items: center; gap: 14px; background: #1e1e24; padding: 14px; border-radius: 12px; border: 1px solid #2c2c34; margin-bottom: 18px; }
      .ac-avatar-lg { width: 54px; height: 54px; border-radius: 50%; object-fit: cover; background: #ff4757; color: #fff; display: flex; align-items: center; justify-content: center; font-size: 22px; font-weight: bold; flex-shrink: 0; }
      .ac-name-row { display: flex; align-items: center; gap: 6px; font-size: 16px; font-weight: bold; }
      .ac-handle { font-size: 12px; color: #888; margin-top: 2px; }
    `;
    document.head.appendChild(style);

    const drawerHTML = `
      <div class="drawer-backdrop" id="drawerBackdrop"></div>
      <aside class="side-drawer" id="sideDrawer">
        <div class="drawer-header">
          <h3 id="drawerTitle">Link_Stream Account</h3>
          <button class="drawer-close-btn" id="closeDrawerBtn">✕</button>
        </div>

        <div class="drawer-body">
          <!-- GUEST VIEW: Username & Password Login -->
          <div id="drawerAuthSection">
            <div class="auth-tabs">
              <button type="button" class="auth-tab active" id="tabSignIn">Log In</button>
              <button type="button" class="auth-tab" id="tabSignUp">Sign Up</button>
            </div>

            <form id="authForm">
              <label class="drawer-label">Username</label>
              <input type="text" class="drawer-input" id="authUsername" placeholder="e.g. rahul_01" autocomplete="username" required>
              
              <label class="drawer-label">Password</label>
              <input type="password" class="drawer-input" id="authPassword" placeholder="Min 6 characters" minlength="6" autocomplete="current-password" required>
              
              <button type="submit" class="drawer-primary-btn" id="authSubmitBtn">Log In</button>
            </form>
            <div class="drawer-msg" id="authMsg"></div>
          </div>

          <!-- LOGGED-IN VIEW: Account Center -->
          <div id="drawerAccountCenter" style="display:none;">
            <div class="ac-profile-top">
              <div class="ac-avatar-lg" id="acAvatarBox">U</div>
              <div>
                <div class="ac-name-row">
                  <span id="acDisplayName">User</span>
                  <span class="verified-tick" id="acAdminTick" style="display:none;">Official</span>
                </div>
                <div class="ac-handle" id="acHandleText">@user</div>
              </div>
            </div>

            <!-- Admin Studio Button (Sirf Admin ke liye) -->
            <a href="admin.html" class="drawer-primary-btn" id="acAdminStudioBtn" style="display:none; text-align:center; text-decoration:none; margin-bottom:16px;">+ Open Admin Studio</a>

            <form id="profileUpdateForm">
              <label class="drawer-label">Display Name <span id="adminNameLockNote" style="color:#ff6b81; display:none;">(Locked for Admin)</span></label>
              <input type="text" class="drawer-input" id="acInputName" maxlength="30" required>

              <label class="drawer-label">Profile Photo URL (Optional)</label>
              <input type="url" class="drawer-input" id="acInputAvatar" placeholder="https://...">

              <label class="drawer-label">Instagram / Social Handle</label>
              <input type="text" class="drawer-input" id="acInputSocial" placeholder="@your_handle" maxlength="40">

              <label class="drawer-label">Bio</label>
              <input type="text" class="drawer-input" id="acInputBio" placeholder="Apne baare mein kuch likhein..." maxlength="100">

              <button type="submit" class="drawer-primary-btn" id="saveProfileBtn">Save Profile</button>
            </form>

            <div class="drawer-msg" id="profileSaveMsg"></div>

            <hr style="border-color:#26262e; margin:20px 0 14px;">
            <button type="button" class="drawer-secondary-btn" id="signOutBtn" style="color:#ff6b81;">Log Out</button>
          </div>
        </div>
      </aside>
    `;
    document.body.insertAdjacentHTML('beforeend', drawerHTML);
  }

  function renderAvatar(container, avatarUrl, fallbackLetter) {
    if (!container) return;
    if (avatarUrl && avatarUrl.trim() !== '') {
      container.innerHTML = `<img src="${avatarUrl}" style="width:100%; height:100%; border-radius:50%; object-fit:cover;" onerror="this.parentElement.textContent='${fallbackLetter}'">`;
    } else {
      container.textContent = fallbackLetter;
    }
  }

  function formatLoginIdentity(rawInput) {
    const clean = rawInput.trim().toLowerCase();
    if (clean.includes('@')) {
      return { email: clean, username: clean.split('@')[0] };
    }
    const safeUser = clean.replace(/[^a-z0-9._]/g, '');
    return { email: `${safeUser}@linkstream.app`, username: safeUser };
  }

  function openDrawer(mode = 'signin') {
    const backdrop = document.getElementById('drawerBackdrop');
    const drawer = document.getElementById('sideDrawer');
    backdrop.style.display = 'block';
    drawer.classList.add('open');

    if (currentUser && currentProfile) {
      document.getElementById('drawerTitle').innerText = 'Account Center';
      document.getElementById('drawerAuthSection').style.display = 'none';
      document.getElementById('drawerAccountCenter').style.display = 'block';
      document.getElementById('profileSaveMsg').innerText = '';
    } else {
      authMode = mode;
      document.getElementById('authMsg').innerText = '';
      document.getElementById('drawerTitle').innerText = mode === 'signin' ? 'Log In to Link_Stream' : 'Create Link_Stream ID';
      document.getElementById('tabSignIn').classList.toggle('active', mode === 'signin');
      document.getElementById('tabSignUp').classList.toggle('active', mode === 'signup');
      document.getElementById('authSubmitBtn').innerText = mode === 'signin' ? 'Log In' : 'Create Account';
      document.getElementById('drawerAuthSection').style.display = 'block';
      document.getElementById('drawerAccountCenter').style.display = 'none';
    }
  }

  function closeDrawer() {
    document.getElementById('sideDrawer').classList.remove('open');
    document.getElementById('drawerBackdrop').style.display = 'none';
  }

  async function syncSession(session) {
    currentUser = session ? session.user : null;
    currentProfile = null;

    const signInBtn = document.getElementById('openDrawerSignInBtn');
    const profilePill = document.getElementById('headerProfilePill');

    if (currentUser) {
      let { data: prof } = await db
        .from('profiles')
        .select('id, username, display_name, avatar_url, bio, social_handle, is_admin')
        .eq('id', currentUser.id)
        .maybeSingle();

      if (!prof) {
        const { data: isAdm } = await db.from('admins').select('email').eq('email', currentUser.email).maybeSingle();
        prof = {
          id: currentUser.id,
          username: isAdm ? 'admin' : 'member',
          display_name: isAdm ? 'Admin' : 'Member',
          avatar_url: '',
          bio: '',
          social_handle: '',
          is_admin: Boolean(isAdm)
        };
      }

      // Admin Privacy Lock: Admin ke liye email kabhi front-end par nahi aayega
      if (prof.is_admin) {
        prof.display_name = 'Admin';
        prof.username = 'admin';
      }

      currentProfile = prof;

      // Header UI Update
      if (signInBtn) signInBtn.style.display = 'none';
      if (profilePill) {
        profilePill.style.display = 'flex';
        profilePill.classList.toggle('admin-pill', prof.is_admin);
        document.getElementById('headerDisplayName').textContent = prof.display_name;
        document.getElementById('headerAdminTick').style.display = prof.is_admin ? 'inline-block' : 'none';
        renderAvatar(document.getElementById('headerAvatarBox'), prof.avatar_url, prof.display_name.charAt(0).toUpperCase());
      }

      // Account Center UI Update
      document.getElementById('acDisplayName').textContent = prof.display_name;
      document.getElementById('acHandleText').textContent = prof.is_admin ? '@admin • Official Account' : `@${prof.username}`;
      document.getElementById('acAdminTick').style.display = prof.is_admin ? 'inline-block' : 'none';
      document.getElementById('acAdminStudioBtn').style.display = prof.is_admin ? 'block' : 'none';
      renderAvatar(document.getElementById('acAvatarBox'), prof.avatar_url, prof.display_name.charAt(0).toUpperCase());

      const nameInput = document.getElementById('acInputName');
      nameInput.value = prof.display_name;
      nameInput.disabled = prof.is_admin;
      document.getElementById('adminNameLockNote').style.display = prof.is_admin ? 'inline' : 'none';
      document.getElementById('acInputAvatar').value = prof.avatar_url || '';
      document.getElementById('acInputSocial').value = prof.social_handle || '';
      document.getElementById('acInputBio').value = prof.bio || '';
    } else {
      if (signInBtn) signInBtn.style.display = 'inline-block';
      if (profilePill) profilePill.style.display = 'none';
    }

    if (typeof onAuthUpdateCallback === 'function') {
      onAuthUpdateCallback({ user: currentUser, profile: currentProfile });
    }
  }

  function bindEvents(notifyToast) {
    document.getElementById('openDrawerSignInBtn')?.addEventListener('click', () => openDrawer('signin'));
    document.getElementById('headerProfilePill')?.addEventListener('click', () => openDrawer('profile'));
    document.getElementById('closeDrawerBtn').addEventListener('click', closeDrawer);
    document.getElementById('drawerBackdrop').addEventListener('click', closeDrawer);
    document.getElementById('tabSignIn').addEventListener('click', () => openDrawer('signin'));
    document.getElementById('tabSignUp').addEventListener('click', () => openDrawer('signup'));

    // Login / SignUp Submit
    document.getElementById('authForm').addEventListener('submit', async (e) => {
      e.preventDefault();
      const rawVal = document.getElementById('authUsername').value.trim();
      const password = document.getElementById('authPassword').value;
      const { email, username } = formatLoginIdentity(rawVal);
      const authMsg = document.getElementById('authMsg');
      const submitBtn = document.getElementById('authSubmitBtn');

      if (username.length < 3) {
        authMsg.style.color = '#ff6b81';
        authMsg.innerText = 'Username kam se kam 3 letters ka rakhein.';
        return;
      }

      if (authMode === 'signup' && username.startsWith('admin')) {
        authMsg.style.color = '#ff6b81';
        authMsg.innerText = '"Admin" naam reserved hai, koi aur username chunein.';
        return;
      }

      submitBtn.disabled = true;
      authMsg.style.color = '#ccc';
      authMsg.innerText = 'Please wait...';

      if (authMode === 'signup') {
        const { error } = await db.auth.signUp({
          email,
          password,
          options: { data: { full_name: username } }
        });
        submitBtn.disabled = false;
        if (error) {
          authMsg.style.color = '#ff6b81';
          authMsg.innerText = error.message.includes('already registered')
            ? 'Ye username pehle se liya ja chuka hai.'
            : error.message;
        } else {
          closeDrawer();
          e.target.reset();
          if (notifyToast) notifyToast(`Welcome @${username}! 🎉`);
        }
      } else {
        const { error } = await db.auth.signInWithPassword({ email, password });
        submitBtn.disabled = false;
        if (error) {
          authMsg.style.color = '#ff6b81';
          authMsg.innerText = 'Galat username ya password.';
        } else {
          closeDrawer();
          e.target.reset();
          if (notifyToast) notifyToast('Logged in ✓');
        }
      }
    });

    // Profile Update Submit
    document.getElementById('profileUpdateForm').addEventListener('submit', async (e) => {
      e.preventDefault();
      if (!currentUser || !currentProfile) return;

      const msgEl = document.getElementById('profileSaveMsg');
      const saveBtn = document.getElementById('saveProfileBtn');
      const newName = currentProfile.is_admin ? 'Admin' : document.getElementById('acInputName').value.trim();

      if (!currentProfile.is_admin && ['admin', 'administrator', 'link_stream admin', 'linkstream admin'].includes(newName.toLowerCase())) {
        msgEl.style.color = '#ff6b81';
        msgEl.innerText = '"Admin" naam reserved hai, koi aur naam rakhein.';
        return;
      }

      saveBtn.disabled = true;
      saveBtn.innerText = 'Saving...';

      const { error } = await db.from('profiles').update({
        display_name: newName,
        avatar_url: document.getElementById('acInputAvatar').value.trim(),
        social_handle: document.getElementById('acInputSocial').value.trim(),
        bio: document.getElementById('acInputBio').value.trim(),
        updated_at: new Date().toISOString()
      }).eq('id', currentUser.id);

      saveBtn.disabled = false;
      saveBtn.innerText = 'Save Profile';

      if (error) {
        msgEl.style.color = '#ff6b81';
        msgEl.innerText = error.message;
      } else {
        msgEl.style.color = '#2ed573';
        msgEl.innerText = 'Profile updated ✓';
        const { data: { session } } = await db.auth.getSession();
        syncSession(session);
      }
    });

    // Sign Out
    document.getElementById('signOutBtn').addEventListener('click', async () => {
      await db.auth.signOut();
      closeDrawer();
      if (notifyToast) notifyToast('Logged out');
    });
  }

  return {
    init: function ({ onAuthChange, toast } = {}) {
      onAuthUpdateCallback = onAuthChange;
      injectAccountUI();
      bindEvents(toast);
      db.auth.onAuthStateChange((_event, session) => syncSession(session));
    },
    openDrawer,
    getState: () => ({ user: currentUser, profile: currentProfile })
  };
})();

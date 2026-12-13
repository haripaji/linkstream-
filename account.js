// =========================================================
// Link_Stream Server-Independent Account Module (account.js)
// Works seamlessly on the same server OR a separate Auth server
// =========================================================

window.LinkStreamAccount = (function () {
  // Agar config.js mein authDb define hai toh use karein, warna default db
  const authClient = (typeof authDb !== 'undefined') ? authDb : db;
  const profileClient = db; // Profiles hamesha main app ke saath synced rahenge

  let currentUser = null;
  let currentProfile = null;
  let authMode = 'signin';
  let onAuthUpdateCallback = null;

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
      .drawer-msg { font-size: 13px; text-align: center; margin-top: 10px; min-height: 18px; line-height: 1.4; }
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
          <div id="drawerAuthSection">
            <div class="auth-tabs">
              <button type="button" class="auth-tab active" id="tabSignIn">Log In</button>
              <button type="button" class="auth-tab" id="tabSignUp">Sign Up</button>
            </div>

            <form id="authForm">
              <div id="signUpUsernameGroup" style="display:none;">
                <label class="drawer-label">Choose Username *</label>
                <input type="text" class="drawer-input" id="authNewUsername" placeholder="e.g. rahul_01" autocomplete="username">
              </div>

              <label class="drawer-label" id="authIdentifierLabel">Email or Username *</label>
              <input type="text" class="drawer-input" id="authIdentifier" placeholder="Email ya Username dalein" required>
              
              <label class="drawer-label">Password *</label>
              <input type="password" class="drawer-input" id="authPassword" placeholder="Min 6 characters" minlength="6" autocomplete="current-password" required>
              
              <button type="submit" class="drawer-primary-btn" id="authSubmitBtn">Log In</button>
            </form>
            <div class="drawer-msg" id="authMsg"></div>
          </div>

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

            <a href="admin.html" class="drawer-primary-btn" id="acAdminStudioBtn" style="display:none; text-align:center; text-decoration:none; margin-bottom:16px;">+ Open Admin Studio</a>

            <form id="profileUpdateForm">
              <label class="drawer-label">Display Name <span id="adminNameLockNote" style="color:#ff6b81; display:none;">(Locked for Admin)</span></label>
              <input type="text" class="drawer-input" id="acInputName" maxlength="30" required>

              <label class="drawer-label">Profile Photo URL (Optional)</label>
              <input type="url" class="drawer-input" id="acInputAvatar" placeholder="https://...">

              <label class="drawer-label">Instagram / Facebook / YouTube Handle</label>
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
      document.getElementById('drawerTitle').innerText = mode === 'signin' ? 'Log In to Link_Stream' : 'Create Account';
      document.getElementById('tabSignIn').classList.toggle('active', mode === 'signin');
      document.getElementById('tabSignUp').classList.toggle('active', mode === 'signup');

      const usernameGroup = document.getElementById('signUpUsernameGroup');
      const newUsernameInput = document.getElementById('authNewUsername');
      const idLabel = document.getElementById('authIdentifierLabel');
      const idInput = document.getElementById('authIdentifier');

      if (mode === 'signup') {
        usernameGroup.style.display = 'block';
        newUsernameInput.required = true;
        idLabel.innerText = 'Email Address *';
        idInput.type = 'email';
        idInput.placeholder = 'you@example.com';
        document.getElementById('authSubmitBtn').innerText = 'Create Account';
      } else {
        usernameGroup.style.display = 'none';
        newUsernameInput.required = false;
        idLabel.innerText = 'Email or Username *';
        idInput.type = 'text';
        idInput.placeholder = 'Email ya Username dalein';
        document.getElementById('authSubmitBtn').innerText = 'Log In';
      }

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
      let { data: prof } = await profileClient
        .from('profiles')
        .select('id, username, display_name, avatar_url, bio, social_handle, is_admin')
        .eq('id', currentUser.id)
        .maybeSingle();

      // Agar user alag Auth Server se aaya hai aur main server par profile nahi bani hai toh auto-create karein
      if (!prof) {
        const { data: isAdm } = await profileClient.from('admins').select('email').eq('email', currentUser.email).maybeSingle();
        const fallbackUser = (currentUser.user_metadata?.full_name || 'user_' + currentUser.id.slice(0, 6)).toLowerCase().replace(/[^a-z0-9_]/g, '');
        const newProf = {
          id: currentUser.id,
          username: isAdm ? 'admin' : fallbackUser,
          display_name: isAdm ? 'Admin' : (currentUser.user_metadata?.full_name || fallbackUser),
          avatar_url: currentUser.user_metadata?.avatar_url || '',
          bio: isAdm ? 'Official Link_Stream Admin' : '',
          social_handle: '',
          is_admin: Boolean(isAdm)
        };
        await profileClient.from('profiles').upsert(newProf);
        prof = newProf;
      }

      if (prof.is_admin) {
        prof.display_name = 'Admin';
        prof.username = 'admin';
      }

      currentProfile = prof;

      if (signInBtn) signInBtn.style.display = 'none';
      if (profilePill) {
        profilePill.style.display = 'flex';
        profilePill.classList.toggle('admin-pill', prof.is_admin);
        document.getElementById('headerDisplayName').textContent = prof.display_name;
        document.getElementById('headerAdminTick').style.display = prof.is_admin ? 'inline-block' : 'none';
        renderAvatar(document.getElementById('headerAvatarBox'), prof.avatar_url, prof.display_name.charAt(0).toUpperCase());
      }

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

    document.getElementById('authForm').addEventListener('submit', async (e) => {
      e.preventDefault();
      const identifier = document.getElementById('authIdentifier').value.trim();
      const password = document.getElementById('authPassword').value;
      const authMsg = document.getElementById('authMsg');
      const submitBtn = document.getElementById('authSubmitBtn');

      submitBtn.disabled = true;
      authMsg.style.color = '#ccc';
      authMsg.innerText = 'Please wait...';

      if (authMode === 'signup') {
        const rawUsername = document.getElementById('authNewUsername').value.trim().toLowerCase().replace(/[^a-z0-9_]/g, '');

        if (rawUsername.length < 3) {
          submitBtn.disabled = false;
          authMsg.style.color = '#ff6b81';
          authMsg.innerText = 'Username kam se kam 3 letters (a-z, 0-9, _) ka rakhein.';
          return;
        }
        if (rawUsername.startsWith('admin')) {
          submitBtn.disabled = false;
          authMsg.style.color = '#ff6b81';
          authMsg.innerText = '"Admin" naam reserved hai, koi aur username chunein.';
          return;
        }

        const { data: existingUser } = await profileClient.from('profiles').select('id').eq('username', rawUsername).maybeSingle();
        if (existingUser) {
          submitBtn.disabled = false;
          authMsg.style.color = '#ff6b81';
          authMsg.innerText = 'Ye username pehle se liya ja chuka hai.';
          return;
        }

        const { data: signUpData, error } = await authClient.auth.signUp({
          email: identifier,
          password,
          options: { data: { full_name: rawUsername } }
        });

        submitBtn.disabled = false;
        if (error) {
          authMsg.style.color = '#ff6b81';
          authMsg.innerText = error.message;
        } else if (signUpData.user && !signUpData.session) {
          authMsg.style.color = '#ffa502';
          authMsg.innerText = 'Account ban gaya hai! Apna email verify karein, phir Log In karein.';
        } else {
          if (signUpData.user) {
            await profileClient.from('profiles').upsert({
              id: signUpData.user.id,
              username: rawUsername,
              display_name: rawUsername,
              is_admin: false
            });
          }
          closeDrawer();
          e.target.reset();
          if (notifyToast) notifyToast(`Welcome @${rawUsername}! 🎉`);
        }
      } else {
        let loginEmail = identifier;
        if (!identifier.includes('@')) {
          const { data: resolvedEmail } = await authClient.rpc('get_email_by_username', { login_identifier: identifier });
          if (!resolvedEmail) {
            submitBtn.disabled = false;
            authMsg.style.color = '#ff6b81';
            authMsg.innerText = 'Ye username nahi mila. Apna email ya sahi username dalein.';
            return;
          }
          loginEmail = resolvedEmail;
        }

        const { error } = await authClient.auth.signInWithPassword({ email: loginEmail, password });
        submitBtn.disabled = false;

        if (error) {
          authMsg.style.color = '#ff6b81';
          authMsg.innerText = error.message.includes('Email not confirmed')
            ? 'Email verify nahi hua hai. Apna inbox check karein.'
            : 'Galat email/username ya password.';
        } else {
          closeDrawer();
          e.target.reset();
          if (notifyToast) notifyToast('Logged in ✓');
        }
      }
    });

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

      const { error } = await profileClient.from('profiles').update({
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
        const { data: { session } } = await authClient.auth.getSession();
        syncSession(session);
      }
    });

    document.getElementById('signOutBtn').addEventListener('click', async () => {
      await authClient.auth.signOut();
      closeDrawer();
      if (notifyToast) notifyToast('Logged out');
    });
  }

  return {
    init: function ({ onAuthChange, toast } = {}) {
      onAuthUpdateCallback = onAuthChange;
      injectAccountUI();
      bindEvents(toast);
      authClient.auth.onAuthStateChange((_event, session) => syncSession(session));
    },
    openDrawer,
    getState: () => ({ user: currentUser, profile: currentProfile })
  };
})();
// ==========================================
// Google OAuth Sign-In & Auto-Profile Setup
// ==========================================

async function signInWithGoogle() {
  try {
    const redirectUrl = window.location.origin + window.location.pathname;
    const { error } = await authDb.auth.signInWithOAuth({
      provider: 'google',
      options: {
        redirectTo: redirectUrl,
        queryParams: {
          access_type: 'offline',
          prompt: 'select_account'
        }
      }
    });
    if (error) throw error;
  } catch (err) {
    console.error('Google Sign-In Error:', err.message);
    alert('Google sign-in failed: ' + err.message);
  }
}

async function ensureUserProfile(authUser) {
  if (!authUser) return null;

  const { data: existing } = await db
    .from('profiles')
    .select('*')
    .eq('id', authUser.id)
    .maybeSingle();

  if (existing) return existing;

  const meta = authUser.user_metadata || {};
  const rawName = (meta.full_name || meta.name || authUser.email.split('@')[0] || 'user').trim();
  const isBlockedAdmin = /^admin/i.test(rawName);

  const safeDisplayName = isBlockedAdmin ? 'StreamUser' : rawName.slice(0, 30);
  const baseHandle = rawName
    .toLowerCase()
    .replace(/[^a-z0-9_]/g, '')
    .replace(/^admin.*/i, 'user') || 'user';
  const uniqueUsername = `${baseHandle.slice(0, 14)}_${authUser.id.slice(0, 5)}`;

  const newProfile = {
    id: authUser.id,
    username: uniqueUsername,
    display_name: safeDisplayName,
    avatar_url: meta.avatar_url || meta.picture || '',
    is_admin: false
  };

  const { data: created, error: insertErr } = await db
    .from('profiles')
    .insert([newProfile])
    .select()
    .single();

  if (insertErr) {
    console.error('Profile auto-create failed:', insertErr.message);
    return newProfile;
  }
  return created;
}

authDb.auth.onAuthStateChange(async (event, session) => {
  if ((event === 'SIGNED_IN' || event === 'INITIAL_SESSION') && session?.user) {
    const profile = await ensureUserProfile(session.user);
    if (window.LinkStreamAccount && typeof window.LinkStreamAccount.setState === 'function') {
      window.LinkStreamAccount.setState({ user: session.user, profile });
    }
    if (window.location.hash.includes('access_token') || window.location.search.includes('code=')) {
      window.history.replaceState({}, document.title, window.location.pathname);
    }
  } else if (event === 'SIGNED_OUT') {
    if (window.LinkStreamAccount && typeof window.LinkStreamAccount.setState === 'function') {
      window.LinkStreamAccount.setState({ user: null, profile: null });
    }
  }
});

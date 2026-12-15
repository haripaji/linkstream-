// =========================================================
// Link_Stream Server-Independent Account Module (account.js)
// Instagram @username, Red/Blue Ticks & Multi-Server Passport
// =========================================================

window.LinkStreamAccount = (function () {
  const authClient = (typeof authDb !== 'undefined') ? authDb : db;
  const profileClient = (typeof socialDb !== 'undefined') ? socialDb : db;
  const SITE_URL = (window.LS_CONFIG && window.LS_CONFIG.SITE_URL) || (window.location.origin + window.location.pathname);

  let currentUser = null;
  let currentProfile = null;
  let authMode = 'signin';
  const authListeners = new Set();

  function validateIgHandle(raw, isAdmin = false) {
    const clean = String(raw || '').trim().toLowerCase().replace(/^@+/, '');
    if (clean.length < 3 || clean.length > 30) {
      return { valid: false, clean, message: 'Username 3 se 30 characters (a-z, 0-9, ., _) ka rakhein.' };
    }
    if (!/^[a-z0-9._]+$/.test(clean) || clean.startsWith('.') || clean.endsWith('.') || clean.includes('..')) {
      return { valid: false, clean, message: 'Instagram rules: sirf a-z, 0-9, dot (.) aur _ allowed hain (.. ya end dot nahi).' };
    }
    if (!isAdmin && /^admin/i.test(clean)) {
      return { valid: false, clean, message: '"Admin" naam reserved hai, koi aur username chunein.' };
    }
    return { valid: true, clean, message: `@${clean} available hai!` };
  }

  function injectAccountUI() {
    if (document.getElementById('sideDrawer')) return;

    const drawerHTML = `
      <div class="drawer-backdrop" id="drawerBackdrop"></div>
      <aside class="side-drawer" id="sideDrawer">
        <div class="drawer-header">
          <h3 id="drawerTitle">Link_Stream Account</h3>
          <button type="button" class="drawer-close-btn" id="closeDrawerBtn">✕</button>
        </div>

        <div class="drawer-body">
          <div id="drawerAuthSection">
            <div class="auth-tabs">
              <button type="button" class="auth-tab active" id="tabSignIn">Log In</button>
              <button type="button" class="auth-tab" id="tabSignUp">Sign Up</button>
            </div>

            <button type="button" class="btn-google-oauth" id="drawerGoogleBtn">
              <svg width="18" height="18" viewBox="0 0 48 48" aria-hidden="true">
                <path fill="#EA4335" d="M24 9.5c3.54 0 6.71 1.22 9.21 3.6l6.85-6.85C35.9 2.38 30.47 0 24 0 14.62 0 6.51 5.38 2.56 13.22l7.98 6.19C12.43 13.72 17.74 9.5 24 9.5z"/>
                <path fill="#4285F4" d="M46.98 24.55c0-1.57-.15-3.09-.38-4.55H24v9.02h12.94c-.58 2.96-2.26 5.48-4.78 7.18l7.73 6c4.51-4.18 7.09-10.36 7.09-17.65z"/>
                <path fill="#FBBC05" d="M10.53 28.59c-.48-1.45-.76-2.99-.76-4.59s.27-3.14.76-4.59l-7.98-6.19C.92 16.46 0 20.12 0 24c0 3.88.92 7.54 2.56 10.78l7.97-6.19z"/>
                <path fill="#34A853" d="M24 48c6.48 0 11.93-2.13 15.89-5.81l-7.73-6c-2.15 1.45-4.92 2.3-8.16 2.3-6.26 0-11.57-4.22-13.47-9.91l-7.98 6.19C6.51 42.62 14.62 48 24 48z"/>
              </svg>
              <span>Continue with Google</span>
            </button>

            <div class="divider-line">— OR —</div>

            <form id="authForm">
              <div id="signUpUsernameGroup" style="display:none;">
                <label class="drawer-label">Instagram-Style Username *</label>
                <input type="text" class="drawer-input" id="authNewUsername" placeholder="e.g. rahul.01" autocomplete="username">
              </div>

              <label class="drawer-label" id="authIdentifierLabel">Email or @Username *</label>
              <input type="text" class="drawer-input" id="authIdentifier" placeholder="Email ya @username dalein" required>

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
                  <span class="verified-tick red-tick" id="acAdminTick" style="display:none;">✓</span>
                </div>
                <div class="ac-handle" id="acHandleText">@user</div>
              </div>
            </div>

            <a href="admin.html" class="drawer-primary-btn" id="acAdminStudioBtn" style="display:none; text-align:center; text-decoration:none; margin-bottom:10px;">+ Open Admin Studio</a>
            <a href="profile.html" class="drawer-secondary-btn" style="display:block; text-align:center; text-decoration:none; margin-bottom:14px;">View Full Profile</a>

            <form id="profileUpdateForm">
              <label class="drawer-label">Display Name <span id="adminNameLockNote" style="color:#ff6b81; display:none;">(Locked for Admin)</span></label>
              <input type="text" class="drawer-input" id="acInputName" maxlength="30" required>

              <label class="drawer-label">Instagram-Style @username</label>
              <input type="text" class="drawer-input" id="acInputUsername" maxlength="30" required>

              <label class="drawer-label">Profile Photo URL (Optional)</label>
              <input type="url" class="drawer-input" id="acInputAvatar" placeholder="https://...">

              <label class="drawer-label">Social Link / Handle</label>
              <input type="text" class="drawer-input" id="acInputSocial" placeholder="@your_handle" maxlength="40">

              <label class="drawer-label">Bio</label>
              <input type="text" class="drawer-input" id="acInputBio" placeholder="Apne baare mein kuch likhein..." maxlength="140">

              <button type="submit" class="drawer-primary-btn" id="saveProfileBtn">Save Profile</button>
            </form>

            <div class="drawer-msg" id="profileSaveMsg"></div>

            <div class="drawer-divider"></div>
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
      container.innerHTML = `<img src="${avatarUrl}" alt="" style="width:100%; height:100%; border-radius:50%; object-fit:cover;" onerror="this.parentElement.textContent='${fallbackLetter}'">`;
    } else {
      container.textContent = fallbackLetter;
    }
  }

  function openDrawer(mode = 'signin') {
    const backdrop = document.getElementById('drawerBackdrop');
    const drawer = document.getElementById('sideDrawer');
    if (!backdrop || !drawer) return;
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
        idLabel.innerText = 'Email or @Username *';
        idInput.type = 'text';
        idInput.placeholder = 'Email ya @username dalein';
        document.getElementById('authSubmitBtn').innerText = 'Log In';
      }

      document.getElementById('drawerAuthSection').style.display = 'block';
      document.getElementById('drawerAccountCenter').style.display = 'none';
    }
  }

  function closeDrawer() {
    document.getElementById('sideDrawer')?.classList.remove('open');
    const backdrop = document.getElementById('drawerBackdrop');
    if (backdrop) backdrop.style.display = 'none';
  }

  async function signInWithGoogle() {
    try {
      const { error } = await authClient.auth.signInWithOAuth({
        provider: 'google',
        options: {
          redirectTo: SITE_URL,
          queryParams: {
            access_type: 'offline',
            prompt: 'select_account'
          }
        }
      });
      if (error) throw error;
    } catch (err) {
      console.error('Google Sign-In Error:', err.message);
      const authMsg = document.getElementById('authMsg');
      if (authMsg) {
        authMsg.style.color = '#ff6b81';
        authMsg.innerText = 'Google sign-in failed: ' + err.message;
      }
    }
  }

  async function syncSession(session) {
    currentUser = session ? session.user : null;
    currentProfile = null;

    const signInBtn = document.getElementById('openDrawerSignInBtn');
    const profilePill = document.getElementById('headerProfilePill');

    if (currentUser) {
      if (window.location.hash.includes('access_token') || window.location.search.includes('code=')) {
        window.history.replaceState({}, document.title, window.location.pathname);
      }

      let { data: prof } = await profileClient
        .from('profiles')
        .select('id, username, display_name, avatar_url, bio, social_handle, is_admin, is_premium, badge_type, social_goals')
        .eq('id', currentUser.id)
        .maybeSingle();

      // Multi-Server Failover / Migration: Agar naye server par profile nahi hai toh Passport snapshot se restore karein
      if (!prof) {
        const passport = window.LinkStreamPassport?.getSnapshot?.(currentUser.id);
        const { data: isAdm } = await profileClient.from('admins').select('email').eq('email', currentUser.email).maybeSingle();
        const meta = currentUser.user_metadata || {};
        const rawName = (passport?.display_name || meta.full_name || meta.name || 'user_' + currentUser.id.slice(0, 5)).trim();
        const isBlockedAdmin = !isAdm && /^admin/i.test(rawName);
        const safeBase = (passport?.username || rawName)
          .toLowerCase()
          .replace(/[^a-z0-9._]/g, '')
          .replace(/\.{2,}/g, '.')
          .replace(/^\.+|\.+$/g, '')
          .replace(/^admin.*/i, 'user') || 'user';
        const uniqueUsername = isAdm ? 'admin' : (passport?.username || `${safeBase.slice(0, 14)}_${currentUser.id.slice(0, 5)}`);

        const newProf = {
          id: currentUser.id,
          username: uniqueUsername,
          display_name: isAdm ? 'Admin' : (isBlockedAdmin ? 'StreamUser' : rawName.slice(0, 30)),
          avatar_url: passport?.avatar_url || meta.avatar_url || meta.picture || '',
          bio: passport?.bio || (isAdm ? 'Official Link_Stream Admin' : ''),
          social_handle: passport?.social_handle || '',
          is_admin: Boolean(isAdm),
          is_premium: Boolean(passport?.is_premium),
          badge_type: isAdm ? 'red' : (passport?.is_premium ? 'blue' : 'none'),
          social_goals: Array.isArray(passport?.social_goals) ? passport.social_goals : []
        };
        await profileClient.from('profiles').upsert(newProf);
        prof = newProf;
      }

      if (prof.is_admin) {
        prof.display_name = 'Admin';
        prof.badge_type = 'red';
      }

      currentProfile = prof;
      window.LinkStreamPassport?.saveSnapshot?.(prof);

      if (signInBtn) signInBtn.style.display = 'none';
      if (profilePill) {
        profilePill.style.display = 'inline-flex';
        profilePill.classList.toggle('admin-pill', Boolean(prof.is_admin));
        const nameEl = document.getElementById('headerDisplayName');
        if (nameEl) nameEl.textContent = prof.is_admin ? 'Admin' : `@${prof.username}`;
        const tickEl = document.getElementById('headerAdminTick');
        if (tickEl) {
          if (prof.is_admin) {
            tickEl.style.display = 'inline-block';
            tickEl.className = 'verified-tick red-tick';
          } else if (prof.is_premium) {
            tickEl.style.display = 'inline-block';
            tickEl.className = 'verified-tick blue-tick';
          } else {
            tickEl.style.display = 'none';
          }
        }
        renderAvatar(document.getElementById('headerAvatarBox'), prof.avatar_url, prof.display_name.charAt(0).toUpperCase());
      }

      const acName = document.getElementById('acDisplayName');
      if (acName) {
        acName.textContent = prof.display_name;
        document.getElementById('acHandleText').textContent = prof.is_admin ? `@${prof.username} • Admin Verified` : `@${prof.username}`;
        const acTick = document.getElementById('acAdminTick');
        if (acTick) {
          acTick.style.display = (prof.is_admin || prof.is_premium) ? 'inline-block' : 'none';
          acTick.className = prof.is_admin ? 'verified-tick red-tick' : 'verified-tick blue-tick';
        }
        document.getElementById('acAdminStudioBtn').style.display = prof.is_admin ? 'block' : 'none';
        renderAvatar(document.getElementById('acAvatarBox'), prof.avatar_url, prof.display_name.charAt(0).toUpperCase());

        const nameInput = document.getElementById('acInputName');
        nameInput.value = prof.display_name;
        nameInput.disabled = Boolean(prof.is_admin);
        document.getElementById('adminNameLockNote').style.display = prof.is_admin ? 'inline' : 'none';
        document.getElementById('acInputUsername').value = prof.username || '';
        document.getElementById('acInputAvatar').value = prof.avatar_url || '';
        document.getElementById('acInputSocial').value = prof.social_handle || '';
        document.getElementById('acInputBio').value = prof.bio || '';
      }
    } else {
      if (signInBtn) signInBtn.style.display = 'inline-flex';
      if (profilePill) profilePill.style.display = 'none';
    }

    const payload = { user: currentUser, profile: currentProfile };
    if (typeof onAuthUpdateCallback === 'function') onAuthUpdateCallback(payload);
    authListeners.forEach((fn) => {
      try { fn(payload); } catch (_) {}
    });
  }

  function bindEvents(notifyToast) {
    document.getElementById('openDrawerSignInBtn')?.addEventListener('click', () => openDrawer('signin'));
    document.getElementById('headerProfilePill')?.addEventListener('click', () => openDrawer('profile'));
    document.getElementById('closeDrawerBtn')?.addEventListener('click', closeDrawer);
    document.getElementById('drawerBackdrop')?.addEventListener('click', closeDrawer);
    document.getElementById('tabSignIn')?.addEventListener('click', () => openDrawer('signin'));
    document.getElementById('tabSignUp')?.addEventListener('click', () => openDrawer('signup'));
    document.getElementById('drawerGoogleBtn')?.addEventListener('click', signInWithGoogle);

    document.getElementById('authForm')?.addEventListener('submit', async (e) => {
      e.preventDefault();
      const identifier = document.getElementById('authIdentifier').value.trim();
      const password = document.getElementById('authPassword').value;
      const authMsg = document.getElementById('authMsg');
      const submitBtn = document.getElementById('authSubmitBtn');

      submitBtn.disabled = true;
      authMsg.style.color = '#ccc';
      authMsg.innerText = 'Please wait...';

      if (authMode === 'signup') {
        const check = validateIgHandle(document.getElementById('authNewUsername').value, false);
        if (!check.valid) {
          submitBtn.disabled = false;
          authMsg.style.color = '#ff6b81';
          authMsg.innerText = check.message;
          return;
        }
        const rawUsername = check.clean;

        const { data: existingUser } = await profileClient.from('profiles').select('id').eq('username', rawUsername).maybeSingle();
        if (existingUser) {
          submitBtn.disabled = false;
          authMsg.style.color = '#ff6b81';
          authMsg.innerText = `@${rawUsername} pehle se liya ja chuka hai.`;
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
            const createdProf = {
              id: signUpData.user.id,
              username: rawUsername,
              display_name: rawUsername,
              is_admin: false,
              is_premium: false,
              badge_type: 'none',
              social_goals: []
            };
            await profileClient.from('profiles').upsert(createdProf);
            window.LinkStreamPassport?.saveSnapshot?.(createdProf);
          }
          closeDrawer();
          e.target.reset();
          if (notifyToast) notifyToast(`Welcome @${rawUsername}!`);
        }
      } else {
        let loginEmail = identifier;
        if (!identifier.includes('@')) {
          const cleanHandle = identifier.replace(/^@+/, '');
          const { data: resolvedEmail } = await profileClient.rpc('get_email_by_username', { p_username: cleanHandle });
          if (!resolvedEmail) {
            submitBtn.disabled = false;
            authMsg.style.color = '#ff6b81';
            authMsg.innerText = 'Ye @username nahi mila. Apna email ya sahi username dalein.';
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

    document.getElementById('profileUpdateForm')?.addEventListener('submit', async (e) => {
      e.preventDefault();
      if (!currentUser || !currentProfile) return;

      const msgEl = document.getElementById('profileSaveMsg');
      const saveBtn = document.getElementById('saveProfileBtn');
      const newName = currentProfile.is_admin ? 'Admin' : document.getElementById('acInputName').value.trim();
      const handleCheck = validateIgHandle(document.getElementById('acInputUsername').value, Boolean(currentProfile.is_admin));

      if (!handleCheck.valid) {
        msgEl.style.color = '#ff6b81';
        msgEl.innerText = handleCheck.message;
        return;
      }
      if (!currentProfile.is_admin && /^admin/i.test(newName)) {
        msgEl.style.color = '#ff6b81';
        msgEl.innerText = '"Admin" naam reserved hai, koi aur naam rakhein.';
        return;
      }

      saveBtn.disabled = true;
      saveBtn.innerText = 'Saving...';

      const { error } = await profileClient.from('profiles').update({
        username: handleCheck.clean,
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

    document.getElementById('signOutBtn')?.addEventListener('click', async () => {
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
    subscribe(fn) {
      authListeners.add(fn);
      if (currentUser || currentProfile) fn({ user: currentUser, profile: currentProfile });
      return () => authListeners.delete(fn);
    },
    openDrawer,
    closeDrawer,
    signInWithGoogle,
    validateIgHandle,
    getState: () => ({ user: currentUser, profile: currentProfile })
  };
})();

window.signInWithGoogle = () => window.LinkStreamAccount.signInWithGoogle();

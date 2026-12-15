/**
 * Link_Stream — Multi-Server Ready Configuration & Profile Sync Router (config.js)
 */
const PRIMARY_SUPABASE_URL = 'https://ekifqbrmoltbzhrcjcaf.supabase.co';
const PRIMARY_SUPABASE_ANON_KEY = 'sb_publishable_YvnWbfvn1-f0b-YkJK513Q_OJyR6Fbh';


// Future Multi-Server Slots (Abhi sab Primary server par hain; baad mein alag server URL/Key daal sakte hain)
const SERVERS = {
  auth: { url: PRIMARY_SUPABASE_URL, key: PRIMARY_SUPABASE_ANON_KEY },
  media: { url: PRIMARY_SUPABASE_URL, key: PRIMARY_SUPABASE_ANON_KEY },
  social: { url: PRIMARY_SUPABASE_URL, key: PRIMARY_SUPABASE_ANON_KEY },
  chat: { url: PRIMARY_SUPABASE_URL, key: PRIMARY_SUPABASE_ANON_KEY }
};

window.LS_CONFIG = {
  SITE_URL: 'https://haripaji.github.io/linkstream-/',
  RESTRICTED_CATEGORY: 'Category',
  PAGE_SIZE: 24,
  ACTIVE_SERVER_ID: 'linktakl_primary_v1'
};

function createClientSafe(cfg, defaultClient) {
  if (!cfg || !cfg.url || cfg.url === PRIMARY_SUPABASE_URL) return defaultClient;
  return window.supabase.createClient(cfg.url, cfg.key);
}

// Primary DB client (Backward compatible with existing code)
window.db = window.supabase.createClient(PRIMARY_SUPABASE_URL, PRIMARY_SUPABASE_ANON_KEY);
window.authDb = createClientSafe(SERVERS.auth, window.db);
window.mediaDb = createClientSafe(SERVERS.media, window.db);
window.socialDb = createClientSafe(SERVERS.social, window.db);
window.chatDb = createClientSafe(SERVERS.chat, window.db);

/**
 * Multi-Server User Identity Passport:
 * Agar user future mein kisi naye server par shift hota hai, toh uska username,
 * bio, avatar, badge_type aur social_goals bina data khoye naye server par sync ho jayenge.
 */
window.LinkStreamPassport = {
  saveSnapshot(profile) {
    if (!profile || !profile.id) return;
    const snapshot = {
      id: profile.id,
      username: profile.username,
      display_name: profile.display_name,
      avatar_url: profile.avatar_url || '',
      bio: profile.bio || '',
      social_handle: profile.social_handle || '',
      is_admin: Boolean(profile.is_admin),
      is_premium: Boolean(profile.is_premium),
      badge_type: profile.badge_type || 'none',
      social_goals: Array.isArray(profile.social_goals) ? profile.social_goals : [],
      synced_at: new Date().toISOString()
    };
    try {
      localStorage.setItem('ls_user_passport_' + profile.id, JSON.stringify(snapshot));
    } catch (_) {}
  },

  getSnapshot(userId) {
    try {
      const raw = localStorage.getItem('ls_user_passport_' + userId);
      return raw ? JSON.parse(raw) : null;
    } catch (_) {
      return null;
    }
  }
};

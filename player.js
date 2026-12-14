// =========================================================
// Link_Stream Universal Player & Infinite Shorts Engine (player.js)
// Clean unified module: youtube-nocookie.com, Zero-Early-Repeat
// Infinite Shorts Loop, Instagram, Facebook, Drive, Direct MP4,
// HLS (.m3u8), AI Embeds, & External Launch Cards (Gemini / ChatGPT)
// =========================================================

window.LinkStreamPlayer = (function () {
  let currentHls = null;
  let activeVideo = null;
  let reelsObserver = null;
  let infinitePool = [];
  let seenIds = new Set();
  let isAppendingReels = false;

  let hooks = {
    onVideoChange: null,
    onLikeClick: null,
    onShareClick: null,
    onCommentOpen: null,
    onViewRecord: null,
    onNeedMoreShorts: null,
    isLiked: () => false
  };

  function escapeHtml(str) {
    return String(str ?? '')
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#39;');
  }

  function shuffleNoImmediateRepeat(list, avoidFirstId = null) {
    const arr = [...list];
    for (let i = arr.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      [arr[i], arr[j]] = [arr[j], arr[i]];
    }
    if (avoidFirstId && arr.length > 1 && String(arr[0].id) === String(avoidFirstId)) {
      const swapIdx = Math.min(arr.length - 1, Math.max(1, Math.floor(arr.length / 2)));
      [arr[0], arr[swapIdx]] = [arr[swapIdx], arr[0]];
    }
    return arr;
  }

  function buildCleanYouTubeUrl(videoId, { autoplay = true, loop = false } = {}) {
    const params = new URLSearchParams({
      autoplay: autoplay ? '1' : '0',
      rel: '0',
      modestbranding: '1',
      playsinline: '1',
      iv_load_policy: '3'
    });
    if (window.location.origin && window.location.origin !== 'null') {
      params.set('origin', window.location.origin);
    }
    if (loop) {
      params.set('loop', '1');
      params.set('playlist', videoId);
    }
    return `https://www.youtube-nocookie.com/embed/${videoId}?${params.toString()}`;
  }

  // 1. UNIVERSAL + AI URL PARSER
  function parseVideoSource(url) {
    const cleanUrl = (url || '').trim();

    if (/gemini\.google|g\.co\/gemini|aistudio\.google|chatgpt\.com\/share|chat\.openai\.com\/share|openai\.com/i.test(cleanUrl)) {
      const isGemini = /gemini|aistudio/i.test(cleanUrl);
      return {
        type: 'external_card',
        label: isGemini ? 'Gemini AI' : 'ChatGPT',
        platformName: isGemini ? 'Google Gemini' : 'ChatGPT',
        url: cleanUrl
      };
    }

    const ytMatch = cleanUrl.match(/(?:youtube(?:-nocookie)?\.com\/(?:[^\/]+\/.+\/|(?:v|e(?:mbed)?|shorts)\/|.*[?&]v=)|youtu\.be\/)([^"&?\/\s]{11})/);
    if (ytMatch) {
      const vidId = ytMatch[1];
      const isShort = cleanUrl.includes('/shorts/');
      return {
        type: 'youtube',
        id: vidId,
        label: 'YouTube',
        isVertical: isShort,
        embedUrl: buildCleanYouTubeUrl(vidId, { autoplay: true, loop: isShort }),
        autoThumb: `https://img.youtube.com/vi/${vidId}/hqdefault.jpg`
      };
    }

    const igMatch = cleanUrl.match(/instagram\.com\/(reel|p|tv)\/([a-zA-Z0-9_-]+)/i);
    if (igMatch) {
      return {
        type: 'iframe',
        label: 'Instagram',
        isVertical: true,
        embedUrl: `https://www.instagram.com/${igMatch[1]}/${igMatch[2]}/embed/`
      };
    }

    if (/facebook\.com\/|fb\.watch\//i.test(cleanUrl)) {
      const isFbReel = /\/reel\//i.test(cleanUrl);
      return {
        type: 'iframe',
        label: isFbReel ? 'FB Reel' : 'Facebook',
        isVertical: isFbReel,
        embedUrl: `https://www.facebook.com/plugins/video.php?href=${encodeURIComponent(cleanUrl)}&show_text=false&autoplay=true`
      };
    }

    if (/runwayml\.com|pika\.art|klingai\.com|lumalabs\.ai|hailuoai\.video|heygen\.com|synthesia\.io/i.test(cleanUrl)) {
      if (/\.(mp4|webm|mov)(\?.*)?$/i.test(cleanUrl)) {
        return { type: 'native', label: 'AI Video', streamUrl: cleanUrl };
      }
      const heygenMatch = cleanUrl.match(/app\.heygen\.com\/share\/([a-zA-Z0-9_-]+)/i);
      if (heygenMatch) return { type: 'iframe', label: 'HeyGen AI', embedUrl: `https://app.heygen.com/embeds/${heygenMatch[1]}` };
      const synthMatch = cleanUrl.match(/share\.synthesia\.io\/([a-zA-Z0-9_-]+)/i);
      if (synthMatch) return { type: 'iframe', label: 'Synthesia AI', embedUrl: `https://share.synthesia.io/embeds/videos/${synthMatch[1]}` };
      return { type: 'iframe', label: 'AI Video', embedUrl: cleanUrl };
    }

    const pinMatch = cleanUrl.match(/pinterest\.[a-z.]+\/pin\/(\d+)/i);
    if (pinMatch) return { type: 'iframe', label: 'Pinterest', isVertical: true, embedUrl: `https://assets.pinterest.com/ext/embed.html?id=${pinMatch[1]}` };
    const driveMatch = cleanUrl.match(/drive\.google\.com\/file\/d\/([^\/]+)/);
    if (driveMatch) return { type: 'iframe', label: 'Drive', embedUrl: `https://drive.google.com/file/d/${driveMatch[1]}/preview` };
    const vimeoMatch = cleanUrl.match(/vimeo\.com\/(?:video\/)?(\d+)/);
    if (vimeoMatch) return { type: 'iframe', label: 'Vimeo', embedUrl: `https://player.vimeo.com/video/${vimeoMatch[1]}?autoplay=1&loop=1` };
    const dmMatch = cleanUrl.match(/(?:dailymotion\.com\/video\/|dai\.ly\/)([a-zA-Z0-9]+)/);
    if (dmMatch) return { type: 'iframe', label: 'Dailymotion', embedUrl: `https://www.dailymotion.com/embed/video/${dmMatch[1]}?autoplay=1` };

    if (cleanUrl.includes('.m3u8')) return { type: 'hls', label: 'HLS', streamUrl: cleanUrl };
    if (/\.(mp4|webm|ogg|mov|mkv)(\?.*)?$/i.test(cleanUrl)) return { type: 'native', label: 'MP4', streamUrl: cleanUrl };

    return { type: 'iframe', label: 'Web', embedUrl: cleanUrl };
  }

  function renderExternalLaunchCard(video, source) {
    return `
      <div class="ls-external-card">
        <div class="ls-external-badge">${escapeHtml(source.platformName || 'External Link')}</div>
        <h3>${escapeHtml(video.title || 'Open Shared Link')}</h3>
        <p>${escapeHtml(source.platformName || 'Platform')} security policy ke karan direct iframe embed block karta hai.</p>
        <a href="${escapeHtml(source.url)}" target="_blank" rel="noopener noreferrer" class="ls-external-btn">
          Open in ${escapeHtml(source.platformName || 'Browser')} ↗
        </a>
      </div>
    `;
  }

  function isShortForm(video) {
    const parsed = parseVideoSource(video.video_url);
    return video.category === 'Shorts / Reels' || video.category === 'Short' || Boolean(parsed.isVertical);
  }

  function destroyPlayer(container) {
    if (currentHls) {
      currentHls.destroy();
      currentHls = null;
    }
    if (container) {
      container.innerHTML = '';
    }
  }

  function mountMediaInto(slot, video, { loop = false } = {}) {
    destroyPlayer(slot);
    const source = parseVideoSource(video.video_url);

    if (source.type === 'external_card') {
      slot.innerHTML = renderExternalLaunchCard(video, source);
    } else if (source.type === 'hls') {
      const videoEl = document.createElement('video');
      videoEl.className = 'ls-player-video';
      videoEl.controls = true;
      videoEl.autoplay = true;
      videoEl.loop = loop;
      videoEl.playsInline = true;
      slot.appendChild(videoEl);
      if (window.Hls && window.Hls.isSupported()) {
        currentHls = new window.Hls();
        currentHls.loadSource(source.streamUrl);
        currentHls.attachMedia(videoEl);
      } else if (videoEl.canPlayType('application/vnd.apple.mpegurl')) {
        videoEl.src = source.streamUrl;
      }
    } else if (source.type === 'native') {
      slot.innerHTML = `<video class="ls-player-video" src="${escapeHtml(source.streamUrl)}" controls autoplay ${loop ? 'loop' : ''} playsinline></video>`;
    } else {
      const iframeSrc = source.type === 'youtube'
        ? buildCleanYouTubeUrl(source.id, { autoplay: true, loop })
        : source.embedUrl;
      slot.innerHTML = `<iframe class="ls-player-frame" src="${escapeHtml(iframeSrc)}" title="${escapeHtml(video.title)}" referrerpolicy="strict-origin-when-cross-origin" allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture; web-share; fullscreen" allowfullscreen></iframe>`;
    }
    return source;
  }

  // 2. HORIZONTAL VIDEO PLAYER
  function playHorizontal(video) {
    const container = document.getElementById('playerContainer');
    const stickyBar = document.getElementById('stickyPlayerBar');
    const detailsBox = document.getElementById('playerDetailsBox');

    activeVideo = video;
    const source = mountMediaInto(container, video, { loop: false });

    stickyBar.style.display = 'block';
    detailsBox.style.display = 'block';
    document.getElementById('now-playing').innerText = video.title || '';
    document.getElementById('playerViews').innerText = `${video.views || 0} views`;
    document.getElementById('playerLikes').innerText = video.likes || 0;
    document.getElementById('playerTypeBadge').innerText = source.label;
    document.getElementById('directLink').href = video.video_url;

    const likeBtn = document.getElementById('likeBtn');
    if (likeBtn) likeBtn.classList.toggle('liked', hooks.isLiked(video.id));

    if (typeof hooks.onVideoChange === 'function') hooks.onVideoChange(video);
    window.scrollTo({ top: 0, behavior: 'smooth' });
    if (typeof hooks.onViewRecord === 'function') hooks.onViewRecord(video);
  }

  function closeHorizontal() {
    destroyPlayer(document.getElementById('playerContainer'));
    const stickyBar = document.getElementById('stickyPlayerBar');
    const detailsBox = document.getElementById('playerDetailsBox');
    if (stickyBar) stickyBar.style.display = 'none';
    if (detailsBox) detailsBox.style.display = 'none';
    const commentsDrawer = document.getElementById('commentsDrawer');
    if (commentsDrawer) commentsDrawer.style.display = 'none';
    activeVideo = null;
    window.history.replaceState({}, '', window.location.pathname);
  }

  // 3. FULL-SCREEN INFINITE SHORTS PLAYER (NO EARLY REPEATS)
  function createShortSlideElement(video, uniqueDomId) {
    const source = parseVideoSource(video.video_url);
    const alreadyLiked = hooks.isLiked(video.id);
    const authorLabel = video.author_name && !/^admin/i.test(video.author_name) && video.author_name !== 'harendrashrivastav44'
      ? `@${video.author_name.replace(/^@+/, '')}`
      : 'Admin ✓';

    const slide = document.createElement('div');
    slide.className = 'reel-slide';
    slide.dataset.videoId = video.id;

    slide.innerHTML = `
      <div class="reel-media-slot" id="reel-slot-${uniqueDomId}" style="position:relative;"></div>

      <div class="yt-shorts-rail">
        <div class="yt-short-action">
          <button type="button" class="yt-short-btn reel-like-trigger ${alreadyLiked ? 'liked' : ''}" data-vid="${video.id}">♥</button>
          <span class="reel-like-count" data-vid="${video.id}">${video.likes || 0}</span>
        </div>
        <div class="yt-short-action">
          <button type="button" class="yt-short-btn reel-comment-trigger">💬</button>
          <span>Comments</span>
        </div>
        <div class="yt-short-action">
          <button type="button" class="yt-short-btn reel-share-trigger">↪</button>
          <span>Share</span>
        </div>
        <div class="yt-short-action">
          <a class="yt-short-btn" href="${escapeHtml(video.video_url)}" target="_blank" rel="noopener">↗</a>
          <span>Source</span>
        </div>
      </div>

      <div class="yt-shorts-bottom">
        <div class="yt-short-channel">
          <div class="yt-short-avatar">${authorLabel.charAt(0).toUpperCase()}</div>
          <span>${escapeHtml(authorLabel)}</span>
          <span class="yt-short-tag">${escapeHtml(source.label)}</span>
        </div>
        <div class="yt-short-title">${escapeHtml(video.title)}</div>
        <div class="yt-short-views reel-view-count" data-vid="${video.id}">${video.views || 0} views</div>
      </div>
    `;

    slide.querySelector('.reel-like-trigger').onclick = () => hooks.onLikeClick && hooks.onLikeClick(video);
    slide.querySelector('.reel-share-trigger').onclick = () => hooks.onShareClick && hooks.onShareClick(video.id);
    slide.querySelector('.reel-comment-trigger').onclick = () => {
      activeVideo = video;
      if (hooks.onCommentOpen) hooks.onCommentOpen(video);
    };

    return slide;
  }

  function appendReelsSlides(videosBatch) {
    const reelsFeed = document.getElementById('reelsFeed');
    if (!reelsFeed || !videosBatch.length) return;
    videosBatch.forEach((video, idx) => {
      const uid = `${video.id}_${Date.now()}_${idx}`;
      const slide = createShortSlideElement(video, uid);
      reelsFeed.appendChild(slide);
      if (reelsObserver) reelsObserver.observe(slide);
    });
  }

  function deduplicateShorts(list) {
    const map = new Map();
    list.forEach((v) => {
      if (v && !map.has(String(v.id))) map.set(String(v.id), v);
    });
    return Array.from(map.values());
  }

  async function handleEndOfShortsFeed(lastVideoId) {
    if (isAppendingReels) return;
    isAppendingReels = true;

    try {
      // 1. Pehle Supabase se naye unseen Shorts laane ki koshish karein
      if (typeof hooks.onNeedMoreShorts === 'function') {
        const moreVideos = await hooks.onNeedMoreShorts();
        if (Array.isArray(moreVideos) && moreVideos.length > 0) {
          const freshShorts = moreVideos.filter(
            (v) => isShortForm(v) && !seenIds.has(String(v.id))
          );
          if (freshShorts.length > 0) {
            freshShorts.forEach((v) => {
              seenIds.add(String(v.id));
              infinitePool.push(v);
            });
            appendReelsSlides(freshShorts);
            return;
          }
        }
      }

      // 2. Jab poore unique Shorts khatam ho jayein, tabhi naya cycle shuru karein
      if (infinitePool.length > 0) {
        const nextCycle = shuffleNoImmediateRepeat(infinitePool, lastVideoId);
        appendReelsSlides(nextCycle);
      }
    } finally {
      setTimeout(() => { isAppendingReels = false; }, 300);
    }
  }

  async function openReels(allVideos, startVideoId = null) {
    closeHorizontal();

    // Ensure kam se kam 23 unique Shorts load hon agar DB mein uplabdh hon
    let sourcePool = Array.isArray(allVideos) ? [...allVideos] : [];
    let shortVideos = deduplicateShorts(sourcePool.filter(v => isShortForm(v)));

    if (shortVideos.length < 23 && typeof hooks.onNeedMoreShorts === 'function') {
      const extra = await hooks.onNeedMoreShorts(23);
      if (Array.isArray(extra) && extra.length) {
        shortVideos = deduplicateShorts([...shortVideos, ...extra.filter(v => isShortForm(v))]);
      }
    }

    if (shortVideos.length === 0) shortVideos = deduplicateShorts(sourcePool);
    if (shortVideos.length === 0) return;

    if (startVideoId) {
      const idx = shortVideos.findIndex(v => String(v.id) === String(startVideoId));
      if (idx > 0) {
        const [picked] = shortVideos.splice(idx, 1);
        shortVideos.unshift(picked);
      }
    }

    infinitePool = [...shortVideos];
    seenIds = new Set(infinitePool.map(v => String(v.id)));

    const reelsOverlay = document.getElementById('reelsOverlay');
    const reelsFeed = document.getElementById('reelsFeed');
    reelsFeed.innerHTML = '';

    if (reelsObserver) reelsObserver.disconnect();

    reelsObserver = new IntersectionObserver((entries) => {
      entries.forEach(entry => {
        const slide = entry.target;
        const vidId = slide.dataset.videoId;
        const slot = slide.querySelector('.reel-media-slot');
        const videoObj = infinitePool.find(v => String(v.id) === String(vidId));
        if (!videoObj || !slot) return;

        if (entry.isIntersecting) {
          activeVideo = videoObj;
          window.history.replaceState({}, '', `?v=${videoObj.id}`);
          mountMediaInto(slot, videoObj, { loop: true });
          if (typeof hooks.onViewRecord === 'function') hooks.onViewRecord(videoObj);

          // Sirf aakhiri slide par pahunchne par hi agla batch / repeat cycle load karein
          const allSlides = Array.from(reelsFeed.querySelectorAll('.reel-slide'));
          const currentIndex = allSlides.indexOf(slide);
          if (currentIndex >= allSlides.length - 1) {
            handleEndOfShortsFeed(videoObj.id);
          }
        } else {
          destroyPlayer(slot);
        }
      });
    }, { root: reelsFeed, threshold: 0.65 });

    appendReelsSlides(infinitePool);

    reelsOverlay.style.display = 'flex';
    document.body.style.overflow = 'hidden';
  }

  function closeReels() {
    if (reelsObserver) reelsObserver.disconnect();
    const reelsFeed = document.getElementById('reelsFeed');
    destroyPlayer(reelsFeed);
    const reelsOverlay = document.getElementById('reelsOverlay');
    if (reelsOverlay) reelsOverlay.style.display = 'none';
    const commentsDrawer = document.getElementById('commentsDrawer');
    if (commentsDrawer) {
      commentsDrawer.style.display = 'none';
      commentsDrawer.classList.remove('reels-modal');
    }
    document.body.style.overflow = '';
    activeVideo = null;
    window.history.replaceState({}, '', window.location.pathname);
  }

  function syncStatsUI(video) {
    if (activeVideo && String(activeVideo.id) === String(video.id)) {
      const pLikes = document.getElementById('playerLikes');
      const pViews = document.getElementById('playerViews');
      const lBtn = document.getElementById('likeBtn');
      if (pLikes) pLikes.innerText = video.likes || 0;
      if (pViews) pViews.innerText = `${video.views || 0} views`;
      if (lBtn) lBtn.classList.toggle('liked', hooks.isLiked(video.id));
    }

    document.querySelectorAll(`.reel-like-trigger[data-vid="${video.id}"]`).forEach(btn => {
      btn.classList.toggle('liked', hooks.isLiked(video.id));
    });
    document.querySelectorAll(`.reel-like-count[data-vid="${video.id}"]`).forEach(el => {
      el.innerText = video.likes || 0;
    });
    document.querySelectorAll(`.reel-view-count[data-vid="${video.id}"]`).forEach(el => {
      el.innerText = `${video.views || 0} views`;
    });
  }

  return {
    init: function (userHooks = {}) {
      hooks = { ...hooks, ...userHooks };
      document.getElementById('closePlayerBtn')?.addEventListener('click', closeHorizontal);
      document.getElementById('exitReelsBtn')?.addEventListener('click', closeReels);
    },
    parseVideoSource,
    isShortForm,
    destroyPlayer,
    playHorizontal,
    closeHorizontal,
    openReels,
    closeReels,
    syncStatsUI,
    getActiveVideo: () => activeVideo
  };
})();

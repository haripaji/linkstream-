// =========================================================
// Link_Stream Advanced Universal & AI Video Player (player.js)
// Supports: YouTube, Instagram, Facebook, Drive, HLS, MP4,
// AI Video Share Links, Clean External Cards for X-Frame-Blocked
// sites (like gemini.google.com), and Infinite Reels Feed.
// =========================================================

window.LinkStreamPlayer = (function () {
  let currentHls = null;
  let activeVideo = null;
  let reelsObserver = null;
  let infinitePool = [];
  let isAppendingReels = false;

  let hooks = {
    onVideoChange: null,
    onLikeClick: null,
    onShareClick: null,
    onCommentOpen: null,
    onViewRecord: null,
    isLiked: () => false
  };

  // =========================================================
  // 1. UNIVERSAL + AI VIDEO URL PARSER
  // =========================================================
  function parseVideoSource(url) {
    const cleanUrl = (url || '').trim();

    // A. Sites that strictly block iframes (Gemini Share, ChatGPT Share, etc.)
    // Renders a clean "Open in New Tab" card instead of a broken iframe
    if (/gemini\.google\.com|share\.gemini\.google|chatgpt\.com\/share|openai\.com/i.test(cleanUrl)) {
      const isGemini = /gemini\.google/i.test(cleanUrl);
      return {
        type: 'external_card',
        label: isGemini ? 'Gemini AI Share' : 'AI Share Link',
        platformName: isGemini ? 'Google Gemini' : 'AI Platform',
        url: cleanUrl
      };
    }

    // B. YouTube & YouTube Shorts
    const ytMatch = cleanUrl.match(/(?:youtube\.com\/(?:[^\/]+\/.+\/|(?:v|e(?:mbed)?|shorts)\/|.*[?&]v=)|youtu\.be\/)([^"&?\/\s]{11})/);
    if (ytMatch) {
      const vidId = ytMatch[1];
      const isShort = cleanUrl.includes('/shorts/');
      return {
        type: 'youtube',
        label: isShort ? 'YouTube Short' : 'YouTube',
        isVertical: isShort,
        embedUrl: `https://www.youtube.com/embed/${vidId}?autoplay=1&rel=0&loop=1&playlist=${vidId}`,
        autoThumb: `https://img.youtube.com/vi/${vidId}/hqdefault.jpg`
      };
    }

    // C. Instagram Reels / Posts
    const igMatch = cleanUrl.match(/instagram\.com\/(?:reel|p|tv)\/([a-zA-Z0-9_-]+)/i);
    if (igMatch) {
      return {
        type: 'iframe',
        label: 'Instagram Reel',
        isVertical: true,
        embedUrl: `https://www.instagram.com/reel/${igMatch[1]}/embed`
      };
    }

    // D. Facebook Videos & Reels
    if (/facebook\.com\/|fb\.watch\//i.test(cleanUrl)) {
      const isFbReel = /\/reel\//i.test(cleanUrl);
      return {
        type: 'iframe',
        label: isFbReel ? 'Facebook Reel' : 'Facebook',
        isVertical: isFbReel,
        embedUrl: `https://www.facebook.com/plugins/video.php?href=${encodeURIComponent(cleanUrl)}&show_text=false&autoplay=true`
      };
    }

    // E. Embed-Friendly AI Video Platforms (Runway, Pika, Kling, Luma, Hailuo, HeyGen, Synthesia)
    if (/runwayml\.com|pika\.art|klingai\.com|lumalabs\.ai|hailuoai\.video|heygen\.com|synthesia\.io/i.test(cleanUrl)) {
      if (/\.(mp4|webm|mov)(\?.*)?$/i.test(cleanUrl)) {
        return { type: 'native', label: 'AI Video (HD)', streamUrl: cleanUrl };
      }
      const heygenMatch = cleanUrl.match(/app\.heygen\.com\/share\/([a-zA-Z0-9_-]+)/i);
      if (heygenMatch) {
        return { type: 'iframe', label: 'AI Video (HeyGen)', embedUrl: `https://app.heygen.com/embeds/${heygenMatch[1]}` };
      }
      const synthMatch = cleanUrl.match(/share\.synthesia\.io\/([a-zA-Z0-9_-]+)/i);
      if (synthMatch) {
        return { type: 'iframe', label: 'AI Video (Synthesia)', embedUrl: `https://share.synthesia.io/embeds/videos/${synthMatch[1]}` };
      }
      return {
        type: 'iframe',
        label: 'AI Generated Video',
        embedUrl: cleanUrl
      };
    }

    // F. Pinterest, Google Drive, Vimeo, Dailymotion
    const pinMatch = cleanUrl.match(/pinterest\.[a-z.]+\/pin\/(\d+)/i);
    if (pinMatch) {
      return { type: 'iframe', label: 'Pinterest', isVertical: true, embedUrl: `https://assets.pinterest.com/ext/embed.html?id=${pinMatch[1]}` };
    }
    const driveMatch = cleanUrl.match(/drive\.google\.com\/file\/d\/([^\/]+)/);
    if (driveMatch) {
      return { type: 'iframe', label: 'Google Drive', embedUrl: `https://drive.google.com/file/d/${driveMatch[1]}/preview` };
    }
    const vimeoMatch = cleanUrl.match(/vimeo\.com\/(?:video\/)?(\d+)/);
    if (vimeoMatch) {
      return { type: 'iframe', label: 'Vimeo', embedUrl: `https://player.vimeo.com/video/${vimeoMatch[1]}?autoplay=1&loop=1` };
    }
    const dmMatch = cleanUrl.match(/(?:dailymotion\.com\/video\/|dai\.ly\/)([a-zA-Z0-9]+)/);
    if (dmMatch) {
      return { type: 'iframe', label: 'Dailymotion', embedUrl: `https://www.dailymotion.com/embed/video/${dmMatch[1]}?autoplay=1` };
    }

    // G. HLS (.m3u8) & Direct Video Files (.mp4, .webm, .mov, .mkv)
    if (cleanUrl.includes('.m3u8')) {
      return { type: 'hls', label: 'HLS Stream', streamUrl: cleanUrl };
    }
    if (/\.(mp4|webm|ogg|mov|mkv)(\?.*)?$/i.test(cleanUrl)) {
      return { type: 'native', label: 'Direct HD', streamUrl: cleanUrl };
    }

    // H. Fallback Universal Web Embed
    return { type: 'iframe', label: 'Web Embed', embedUrl: cleanUrl };
  }

  // Clean HTML Card for sites that block iframe embedding
  function renderExternalLaunchCard(video, source) {
    return `
      <div style="position:absolute; inset:0; display:flex; flex-direction:column; align-items:center; justify-content:center; text-align:center; padding:24px; background:radial-gradient(circle at top, #1f2235, #0f0f13);">
        <div style="width:54px; height:54px; border-radius:16px; background:rgba(255,71,87,0.16); border:1px solid rgba(255,71,87,0.45); display:flex; align-items:center; justify-content:center; font-size:24px; margin-bottom:12px;">✨</div>
        <div style="font-size:16px; font-weight:700; color:#fff; margin-bottom:6px; max-width:340px;">${video.title}</div>
        <p style="font-size:12px; color:#9a9aa6; margin:0 0 16px; max-width:320px; line-height:1.45;">
          ${source.platformName} blocks embedded players for security. Tap below to view this shared content directly.
        </p>
        <a href="${source.url}" target="_blank" rel="noopener noreferrer"
           style="background:#ff4757; color:#fff; text-decoration:none; padding:10px 22px; border-radius:24px; font-size:13px; font-weight:700; box-shadow:0 4px 14px rgba(255,71,87,0.35);">
          Open in ${source.platformName} ↗
        </a>
      </div>
    `;
  }

  function isShortForm(video) {
    const parsed = parseVideoSource(video.video_url);
    return video.category === 'Shorts / Reels' || Boolean(parsed.isVertical);
  }

  function destroyHls() {
    if (currentHls) {
      currentHls.destroy();
      currentHls = null;
    }
  }

  // =========================================================
  // 2. HORIZONTAL / UNIVERSAL PLAYER
  // =========================================================
  function playHorizontal(video) {
    destroyHls();
    activeVideo = video;

    const source = parseVideoSource(video.video_url);
    const stickyBar = document.getElementById('stickyPlayerBar');
    const detailsBox = document.getElementById('playerDetailsBox');
    const container = document.getElementById('playerContainer');

    stickyBar.style.display = 'block';
    detailsBox.style.display = 'block';
    document.getElementById('now-playing').innerText = video.title;
    document.getElementById('playerViews').innerText = `${video.views || 0} views`;
    document.getElementById('playerLikes').innerText = video.likes || 0;
    document.getElementById('playerTypeBadge').innerText = source.label;
    document.getElementById('directLink').href = video.video_url;

    const likeBtn = document.getElementById('likeBtn');
    if (likeBtn) likeBtn.classList.toggle('liked', hooks.isLiked(video.id));

    container.innerHTML = '';

    if (source.type === 'external_card') {
      container.innerHTML = renderExternalLaunchCard(video, source);
    } else if (source.type === 'hls') {
      const videoEl = document.createElement('video');
      videoEl.controls = true;
      videoEl.autoplay = true;
      videoEl.playsInline = true;
      container.appendChild(videoEl);
      if (window.Hls && Hls.isSupported()) {
        currentHls = new Hls();
        currentHls.loadSource(source.streamUrl);
        currentHls.attachMedia(videoEl);
      } else if (videoEl.canPlayType('application/vnd.apple.mpegurl')) {
        videoEl.src = source.streamUrl;
      }
    } else if (source.type === 'native') {
      container.innerHTML = `<video src="${source.streamUrl}" controls autoplay playsinline></video>`;
    } else {
      container.innerHTML = `
        <iframe 
          src="${source.embedUrl}" 
          allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture; web-share; fullscreen" 
          allowfullscreen>
        </iframe>
      `;
    }

    if (typeof hooks.onVideoChange === 'function') hooks.onVideoChange(video);
    window.scrollTo({ top: 0, behavior: 'smooth' });
    if (typeof hooks.onViewRecord === 'function') hooks.onViewRecord(video);
  }

  function closeHorizontal() {
    destroyHls();
    document.getElementById('playerContainer').innerHTML = '';
    document.getElementById('stickyPlayerBar').style.display = 'none';
    document.getElementById('playerDetailsBox').style.display = 'none';
    const commentsDrawer = document.getElementById('commentsDrawer');
    if (commentsDrawer) commentsDrawer.style.display = 'none';
    activeVideo = null;
    window.history.replaceState({}, '', window.location.pathname);
  }

  // =========================================================
  // 3. INFINITE LOOP REELS / SHORTS ENGINE
  // =========================================================
  function createReelSlideElement(video, uniqueDomId) {
    const source = parseVideoSource(video.video_url);
    const alreadyLiked = hooks.isLiked(video.id);

    const slide = document.createElement('div');
    slide.className = 'reel-slide';
    slide.dataset.videoId = video.id;

    slide.innerHTML = `
      <div class="reel-media-slot" id="reel-slot-${uniqueDomId}" style="position:relative;"></div>
      <div class="reel-actions-rail">
        <div style="text-align:center;">
          <button class="reel-rail-btn reel-like-trigger ${alreadyLiked ? 'liked' : ''}" data-vid="${video.id}">👍</button>
          <div class="reel-rail-label reel-like-count" data-vid="${video.id}">${video.likes || 0}</div>
        </div>
        <div style="text-align:center;">
          <button class="reel-rail-btn reel-comment-trigger">💬</button>
          <div class="reel-rail-label">Chat</div>
        </div>
        <div style="text-align:center;">
          <button class="reel-rail-btn reel-share-trigger">🔗</button>
          <div class="reel-rail-label">Share</div>
        </div>
        <div style="text-align:center;">
          <a class="reel-rail-btn" href="${video.video_url}" target="_blank" rel="noopener">↗</a>
          <div class="reel-rail-label">App</div>
        </div>
      </div>
      <div class="reel-bottom-info">
        <h3>${video.title}</h3>
        <div class="reel-bottom-meta">
          <span class="reel-badge">${source.label}</span>
          <span class="reel-view-count" data-vid="${video.id}">${video.views || 0} views</span>
        </div>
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

  function appendInfiniteReelsBatch(videosBatch) {
    const reelsFeed = document.getElementById('reelsFeed');
    if (!reelsFeed || videosBatch.length === 0) return;

    videosBatch.forEach((video, idx) => {
      const uid = `${video.id}_${Date.now()}_${idx}`;
      const slide = createReelSlideElement(video, uid);
      reelsFeed.appendChild(slide);
      if (reelsObserver) reelsObserver.observe(slide);
    });
  }

  function activateReelSlide(video, slot) {
    activeVideo = video;
    window.history.replaceState({}, '', `?v=${video.id}`);

    const source = parseVideoSource(video.video_url);
    if (source.type === 'external_card') {
      slot.innerHTML = renderExternalLaunchCard(video, source);
    } else if (source.type === 'native') {
      slot.innerHTML = `<video src="${source.streamUrl}" controls autoplay loop playsinline></video>`;
    } else if (source.type === 'hls') {
      const vEl = document.createElement('video');
      vEl.controls = true;
      vEl.autoplay = true;
      vEl.loop = true;
      vEl.playsInline = true;
      slot.appendChild(vEl);
      if (window.Hls && Hls.isSupported()) {
        const hls = new Hls();
        hls.loadSource(source.streamUrl);
        hls.attachMedia(vEl);
      } else {
        vEl.src = source.streamUrl;
      }
    } else {
      slot.innerHTML = `
        <iframe 
          src="${source.embedUrl}" 
          allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture; web-share; fullscreen" 
          allowfullscreen>
        </iframe>
      `;
    }

    if (typeof hooks.onViewRecord === 'function') hooks.onViewRecord(video);
  }

  function openReels(allVideos, startVideoId = null) {
    closeHorizontal();

    let shortVideos = allVideos.filter(v => isShortForm(v));
    if (shortVideos.length === 0) shortVideos = [...allVideos];

    if (startVideoId) {
      const idx = shortVideos.findIndex(v => String(v.id) === String(startVideoId));
      if (idx > 0) {
        const [picked] = shortVideos.splice(idx, 1);
        shortVideos.unshift(picked);
      }
    }

    infinitePool = [...shortVideos];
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
          activateReelSlide(videoObj, slot);

          const allSlides = Array.from(reelsFeed.querySelectorAll('.reel-slide'));
          const currentIndex = allSlides.indexOf(slide);
          if (currentIndex >= allSlides.length - 2 && !isAppendingReels) {
            isAppendingReels = true;
            const nextBatch = [...infinitePool].sort(() => Math.random() - 0.5);
            appendInfiniteReelsBatch(nextBatch);
            setTimeout(() => { isAppendingReels = false; }, 400);
          }
        } else {
          slot.innerHTML = '';
        }
      });
    }, { root: reelsFeed, threshold: 0.65 });

    appendInfiniteReelsBatch(infinitePool);

    reelsOverlay.style.display = 'flex';
    document.body.style.overflow = 'hidden';
  }

  function closeReels() {
    if (reelsObserver) reelsObserver.disconnect();
    const reelsFeed = document.getElementById('reelsFeed');
    if (reelsFeed) reelsFeed.innerHTML = '';
    document.getElementById('reelsOverlay').style.display = 'none';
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
    playHorizontal,
    closeHorizontal,
    openReels,
    closeReels,
    syncStatsUI,
    getActiveVideo: () => activeVideo
  };
})();

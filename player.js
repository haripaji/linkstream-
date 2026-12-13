// =========================================================
// Link_Stream Universal Player & YouTube-Style Shorts Engine (player.js)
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

  // 1. UNIVERSAL + AI URL PARSER (Covers all Gemini/Google/ChatGPT share formats)
  function parseVideoSource(url) {
    const cleanUrl = (url || '').trim();

    // A. Sites that strictly block iframe embedding (Gemini, g.co/gemini, AI Studio, ChatGPT)
    if (/gemini\.google|g\.co\/gemini|aistudio\.google|chatgpt\.com\/share|openai\.com/i.test(cleanUrl)) {
      const isGemini = /gemini|aistudio/i.test(cleanUrl);
      return {
        type: 'external_card',
        label: isGemini ? 'Gemini AI' : 'AI Share',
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
        label: isShort ? 'Short' : 'YouTube',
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
        label: 'Reel',
        isVertical: true,
        embedUrl: `https://www.instagram.com/reel/${igMatch[1]}/embed`
      };
    }

    // D. Facebook Videos & Reels
    if (/facebook\.com\/|fb\.watch\//i.test(cleanUrl)) {
      const isFbReel = /\/reel\//i.test(cleanUrl);
      return {
        type: 'iframe',
        label: isFbReel ? 'FB Reel' : 'Facebook',
        isVertical: isFbReel,
        embedUrl: `https://www.facebook.com/plugins/video.php?href=${encodeURIComponent(cleanUrl)}&show_text=false&autoplay=true`
      };
    }

    // E. Embed-Friendly AI Video Platforms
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

    // F. Pinterest, Google Drive, Vimeo, Dailymotion
    const pinMatch = cleanUrl.match(/pinterest\.[a-z.]+\/pin\/(\d+)/i);
    if (pinMatch) return { type: 'iframe', label: 'Pinterest', isVertical: true, embedUrl: `https://assets.pinterest.com/ext/embed.html?id=${pinMatch[1]}` };
    const driveMatch = cleanUrl.match(/drive\.google\.com\/file\/d\/([^\/]+)/);
    if (driveMatch) return { type: 'iframe', label: 'Drive', embedUrl: `https://drive.google.com/file/d/${driveMatch[1]}/preview` };
    const vimeoMatch = cleanUrl.match(/vimeo\.com\/(?:video\/)?(\d+)/);
    if (vimeoMatch) return { type: 'iframe', label: 'Vimeo', embedUrl: `https://player.vimeo.com/video/${vimeoMatch[1]}?autoplay=1&loop=1` };
    const dmMatch = cleanUrl.match(/(?:dailymotion\.com\/video\/|dai\.ly\/)([a-zA-Z0-9]+)/);
    if (dmMatch) return { type: 'iframe', label: 'Dailymotion', embedUrl: `https://www.dailymotion.com/embed/video/${dmMatch[1]}?autoplay=1` };

    // G. HLS & Direct Video Files
    if (cleanUrl.includes('.m3u8')) return { type: 'hls', label: 'HLS', streamUrl: cleanUrl };
    if (/\.(mp4|webm|ogg|mov|mkv)(\?.*)?$/i.test(cleanUrl)) return { type: 'native', label: 'HD Video', streamUrl: cleanUrl };

    return { type: 'iframe', label: 'Web Embed', embedUrl: cleanUrl };
  }

  function renderExternalLaunchCard(video, source) {
    return `
      <div style="position:absolute; inset:0; display:flex; flex-direction:column; align-items:center; justify-content:center; text-align:center; padding:24px; background:radial-gradient(circle at top, #1f2235, #0f0f13);">
        <div style="width:52px; height:52px; border-radius:16px; background:rgba(255,71,87,0.16); border:1px solid rgba(255,71,87,0.45); display:flex; align-items:center; justify-content:center; font-size:24px; margin-bottom:12px;">✨</div>
        <div style="font-size:16px; font-weight:700; color:#fff; margin-bottom:6px; max-width:340px;">${video.title}</div>
        <p style="font-size:12px; color:#9a9aa6; margin:0 0 16px; max-width:310px; line-height:1.45;">
          ${source.platformName} security reasons se embed player block karta hai. Direct dekhne ke liye neeche tap karein.
        </p>
        <a href="${source.url}" target="_blank" rel="noopener noreferrer"
           style="background:#ff4757; color:#fff; text-decoration:none; padding:10px 22px; border-radius:24px; font-size:13px; font-weight:700;">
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
    if (currentHls) { currentHls.destroy(); currentHls = null; }
  }

  // 2. HORIZONTAL VIDEO PLAYER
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
      videoEl.controls = true; videoEl.autoplay = true; videoEl.playsInline = true;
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
      container.innerHTML = `<iframe src="${source.embedUrl}" allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture; web-share; fullscreen" allowfullscreen></iframe>`;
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

  // 3. YOUTUBE-STYLE FULL-SCREEN VERTICAL SHORTS PLAYER
  function createShortSlideElement(video, uniqueDomId) {
    const source = parseVideoSource(video.video_url);
    const alreadyLiked = hooks.isLiked(video.id);

    const slide = document.createElement('div');
    slide.className = 'reel-slide';
    slide.dataset.videoId = video.id;

    slide.innerHTML = `
      <div class="reel-media-slot" id="reel-slot-${uniqueDomId}" style="position:relative;"></div>

      <!-- YouTube Shorts Right Action Rail -->
      <div class="yt-shorts-rail">
        <div class="yt-short-action">
          <button class="yt-short-btn reel-like-trigger ${alreadyLiked ? 'liked' : ''}" data-vid="${video.id}">👍</button>
          <span class="reel-like-count" data-vid="${video.id}">${video.likes || 0}</span>
        </div>
        <div class="yt-short-action">
          <button class="yt-short-btn reel-comment-trigger">💬</button>
          <span>Comments</span>
        </div>
        <div class="yt-short-action">
          <button class="yt-short-btn reel-share-trigger">↪️</button>
          <span>Share</span>
        </div>
        <div class="yt-short-action">
          <a class="yt-short-btn" href="${video.video_url}" target="_blank" rel="noopener">↗</a>
          <span>Source</span>
        </div>
      </div>

      <!-- YouTube Shorts Bottom Channel & Title Overlay -->
      <div class="yt-shorts-bottom">
        <div class="yt-short-channel">
          <div class="yt-short-avatar">L</div>
          <span>@Link_Stream</span>
          <span class="yt-short-tag">${source.label}</span>
        </div>
        <div class="yt-short-title">${video.title}</div>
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

  function appendInfiniteReelsBatch(videosBatch) {
    const reelsFeed = document.getElementById('reelsFeed');
    if (!reelsFeed || videosBatch.length === 0) return;
    videosBatch.forEach((video, idx) => {
      const uid = `${video.id}_${Date.now()}_${idx}`;
      const slide = createShortSlideElement(video, uid);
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
      vEl.controls = true; vEl.autoplay = true; vEl.loop = true; vEl.playsInline = true;
      slot.appendChild(vEl);
      if (window.Hls && Hls.isSupported()) {
        const hls = new Hls();
        hls.loadSource(source.streamUrl);
        hls.attachMedia(vEl);
      } else vEl.src = source.streamUrl;
    } else {
      slot.innerHTML = `<iframe src="${source.embedUrl}" allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture; web-share; fullscreen" allowfullscreen></iframe>`;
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
/**
 * Link_Stream — Universal & AI Media Player (player.js)
 * Supports: YouTube (Clean No-Cookie), Shorts Infinite Loop, Instagram,
 * Facebook, Google Drive, Direct MP4/WebM, HLS (.m3u8), AI Video Players,
 * & External Launch Cards (Gemini / ChatGPT share links).
 */

window.LinkStreamPlayer = (function () {
  let activeHls = null;
  let shortsState = {
    list: [],
    currentIndex: 0,
    onNeedMore: null,
    onLike: null,
    onComment: null,
    onShare: null,
    isFetchingMore: false
  };

  // 1. Extract YouTube Video ID (supports watch, shorts, youtu.be, embed)
  function extractYouTubeId(url) {
    try {
      const parsed = new URL(url);
      const host = parsed.hostname.replace(/^www\./, '');
      if (host === 'youtu.be') {
        return parsed.pathname.slice(1).split('/')[0];
      }
      if (host.includes('youtube.com') || host.includes('youtube-nocookie.com')) {
        if (parsed.pathname.startsWith('/shorts/')) {
          return parsed.pathname.split('/')[2];
        }
        if (parsed.pathname.startsWith('/embed/')) {
          return parsed.pathname.split('/')[2];
        }
        return parsed.searchParams.get('v');
      }
    } catch (_) {}
    return null;
  }

  // 2. Build Clean Privacy-Enhanced YouTube Embed URL (Prevents Error 153 & clutter)
  function buildCleanYouTubeUrl(videoId, { autoplay = true, loop = false } = {}) {
    const params = new URLSearchParams({
      autoplay: autoplay ? '1' : '0',
      rel: '0',
      modestbranding: '1',
      playsinline: '1',
      iv_load_policy: '3',
      enablejsapi: '1',
      origin: window.location.origin
    });

    if (loop) {
      params.set('loop', '1');
      params.set('playlist', videoId);
    }

    return `https://www.youtube-nocookie.com/embed/${videoId}?${params.toString()}`;
  }

  // 3. Classify URL Source & Render Mode
  function classifyMedia(rawUrl) {
    const url = (rawUrl || '').trim();
    if (!url) return { type: 'invalid', url: '' };

    // YouTube
    const ytId = extractYouTubeId(url);
    if (ytId) {
      return {
        type: 'youtube',
        id: ytId,
        isShort: url.includes('/shorts/'),
        url
      };
    }

    // Platforms that block iframes (External Launch Card)
    if (/gemini\.google\.com|chatgpt\.com\/share|chat\.openai\.com\/share/i.test(url)) {
      const platform = /gemini/i.test(url) ? 'Google Gemini' : 'ChatGPT';
      return { type: 'external_card', platform, url };
    }

    // HLS Stream (.m3u8)
    if (/\.m3u8(\?|$)/i.test(url)) {
      return { type: 'hls', url };
    }

    // Direct Video File (.mp4, .webm, .ogg)
    if (/\.(mp4|webm|ogg)(\?|$)/i.test(url)) {
      return { type: 'direct_video', url };
    }

    // Google Drive
    const driveMatch = url.match(/drive\.google\.com\/file\/d\/([^/]+)/i);
    if (driveMatch) {
      return {
        type: 'iframe',
        embedUrl: `https://drive.google.com/file/d/${driveMatch[1]}/preview`,
        url
      };
    }

    // Instagram Reel / Post
    const igMatch = url.match(/instagram\.com\/(reel|p|tv)\/([^/?#&]+)/i);
    if (igMatch) {
      return {
        type: 'iframe',
        embedUrl: `https://www.instagram.com/${igMatch[1]}/${igMatch[2]}/embed/`,
        url
      };
    }

    // Facebook Video / Reel
    if (/facebook\.com|fb\.watch/i.test(url)) {
      return {
        type: 'iframe',
        embedUrl: `https://www.facebook.com/plugins/video.php?href=${encodeURIComponent(url)}&show_text=false&autoplay=true`,
        url
      };
    }

    // Embeddable AI Video Platforms (Runway, Pika, Kling, Luma, HeyGen, Synthesia)
    if (/runwayml\.com|pika\.art|klingai\.com|lumalabs\.ai|heygen\.com|synthesia\.io/i.test(url)) {
      return { type: 'iframe', embedUrl: url, url };
    }

    // Fallback External Card
    return { type: 'external_card', platform: 'External Source', url };
  }

  // 4. Clean Up Active HLS / Media Instances
  function destroyPlayer(container) {
    if (activeHls) {
      activeHls.destroy();
      activeHls = null;
    }
    if (container) {
      container.innerHTML = '';
    }
  }

  // 5. Render Standard / Main Player into Target Container
  function render(container, videoObj, options = {}) {
    if (!container || !videoObj) return;
    destroyPlayer(container);

    const media = classifyMedia(videoObj.url || videoObj.video_url);
    const autoplay = options.autoplay !== false;
    const loop = Boolean(options.loop);

    if (media.type === 'youtube') {
      const iframe = document.createElement('iframe');
      iframe.src = buildCleanYouTubeUrl(media.id, { autoplay, loop });
      iframe.title = videoObj.title || 'Link_Stream Video';
      iframe.allow = 'accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture; web-share';
      iframe.referrerPolicy = 'strict-origin-when-cross-origin';
      iframe.allowFullscreen = true;
      iframe.className = 'ls-player-frame';
      container.appendChild(iframe);
      return;
    }

    if (media.type === 'direct_video') {
      const video = document.createElement('video');
      video.src = media.url;
      video.controls = true;
      video.autoplay = autoplay;
      video.loop = loop;
      video.playsInline = true;
      video.className = 'ls-player-video';
      container.appendChild(video);
      return;
    }

    if (media.type === 'hls') {
      const video = document.createElement('video');
      video.controls = true;
      video.autoplay = autoplay;
      video.loop = loop;
      video.playsInline = true;
      video.className = 'ls-player-video';
      container.appendChild(video);

      if (window.Hls && window.Hls.isSupported()) {
        activeHls = new window.Hls();
        activeHls.loadSource(media.url);
        activeHls.attachMedia(video);
      } else if (video.canPlayType('application/vnd.apple.mpegurl')) {
        video.src = media.url;
      }
      return;
    }

    if (media.type === 'iframe') {
      const iframe = document.createElement('iframe');
      iframe.src = media.embedUrl;
      iframe.title = videoObj.title || 'Embedded Media';
      iframe.allow = 'autoplay; fullscreen; picture-in-picture';
      iframe.referrerPolicy = 'strict-origin-when-cross-origin';
      iframe.allowFullscreen = true;
      iframe.className = 'ls-player-frame';
      container.appendChild(iframe);
      return;
    }

    container.innerHTML = `
      <div class="ls-external-card">
        <div class="ls-external-badge">${media.platform || 'External Link'}</div>
        <h3>${escapeHtml(videoObj.title || 'Open Shared AI / Media Link')}</h3>
        <p>Security policy ke karan yeh platform direct iframe embed block karta hai.</p>
        <a href="${escapeHtml(media.url)}" target="_blank" rel="noopener noreferrer" class="ls-external-btn">
          Open in ${escapeHtml(media.platform || 'Browser')} ↗
        </a>
      </div>
    `;
  }

  // 6. Full-Screen Vertical Shorts Player with Infinite Loop
  function openShortsPlayer(modalEl, videos, startIndex = 0, callbacks = {}) {
    if (!modalEl || !Array.isArray(videos) || !videos.length) return;

    shortsState = {
      list: [...videos],
      currentIndex: startIndex,
      onNeedMore: callbacks.onNeedMore || null,
      onLike: callbacks.onLike || null,
      onComment: callbacks.onComment || null,
      onShare: callbacks.onShare || null,
      isFetchingMore: false
    };

    modalEl.classList.add('active');
    renderActiveShort(modalEl);
  }

  function renderActiveShort(modalEl) {
    const item = shortsState.list[shortsState.currentIndex];
    if (!item) return;

    const stage = modalEl.querySelector('.shorts-stage');
    const titleEl = modalEl.querySelector('.shorts-title');
    const likeCountEl = modalEl.querySelector('.shorts-like-count');

    if (titleEl) titleEl.textContent = item.title || '';
    if (likeCountEl) likeCountEl.textContent = item.likes_count ?? 0;

    render(stage, item, { autoplay: true, loop: true });

    if (
      shortsState.currentIndex >= shortsState.list.length - 2 &&
      typeof shortsState.onNeedMore === 'function' &&
      !shortsState.isFetchingMore
    ) {
      shortsState.isFetchingMore = true;
      Promise.resolve(shortsState.onNeedMore(shortsState.list.length))
        .then((moreItems) => {
          if (Array.isArray(moreItems) && moreItems.length) {
            shortsState.list.push(...moreItems);
          }
        })
        .finally(() => {
          shortsState.isFetchingMore = false;
        });
    }
  }

  function nextShort(modalEl) {
    if (!shortsState.list.length) return;
    shortsState.currentIndex = (shortsState.currentIndex + 1) % shortsState.list.length;
    renderActiveShort(modalEl);
  }

  function prevShort(modalEl) {
    if (!shortsState.list.length) return;
    shortsState.currentIndex =
      (shortsState.currentIndex - 1 + shortsState.list.length) % shortsState.list.length;
    renderActiveShort(modalEl);
  }

  function closeShortsPlayer(modalEl) {
    if (!modalEl) return;
    const stage = modalEl.querySelector('.shorts-stage');
    destroyPlayer(stage);
    modalEl.classList.remove('active');
  }

  function escapeHtml(str) {
    return String(str)
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;');
  }

  return {
    classifyMedia,
    render,
    destroyPlayer,
    openShortsPlayer,
    nextShort,
    prevShort,
    closeShortsPlayer
  };
})();

/**
 * Link_Stream — Lag-Free Universal & AI Media Player (player.js)
 */
window.LinkStreamPlayer = (function () {
  let activeHls = null;
  let shortsState = {
    list: [],
    currentIndex: 0,
    onNeedMore: null,
    isFetchingMore: false
  };

  function extractYouTubeId(url) {
    try {
      const parsed = new URL(url);
      const host = parsed.hostname.replace(/^www\./, '');
      if (host === 'youtu.be') return parsed.pathname.slice(1).split('/')[0];
      if (host.includes('youtube.com') || host.includes('youtube-nocookie.com')) {
        if (parsed.pathname.startsWith('/shorts/')) return parsed.pathname.split('/')[2];
        if (parsed.pathname.startsWith('/embed/')) return parsed.pathname.split('/')[2];
        return parsed.searchParams.get('v');
      }
    } catch (_) {}
    return null;
  }

  function getThumbnailUrl(videoObj) {
    if (videoObj.thumbnail_url) return videoObj.thumbnail_url;
    const ytId = extractYouTubeId(videoObj.url || '');
    if (ytId) return `https://i.ytimg.com/vi/${ytId}/hqdefault.jpg`;
    return './logo.png';
  }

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

  function classifyMedia(rawUrl) {
    const url = (rawUrl || '').trim();
    if (!url) return { type: 'invalid', url: '' };

    const ytId = extractYouTubeId(url);
    if (ytId) {
      return { type: 'youtube', id: ytId, isShort: url.includes('/shorts/'), url };
    }

    if (/gemini\.google\.com|share\.gemini\.google|chatgpt\.com\/share|chat\.openai\.com\/share/i.test(url)) {
      const platform = /gemini/i.test(url) ? 'Google Gemini' : 'ChatGPT';
      return { type: 'external_card', platform, url };
    }

    if (/\.m3u8(\?|$)/i.test(url)) return { type: 'hls', url };
    if (/\.(mp4|webm|ogg)(\?|$)/i.test(url)) return { type: 'direct_video', url };

    const driveMatch = url.match(/drive\.google\.com\/file\/d\/([^/]+)/i);
    if (driveMatch) {
      return { type: 'iframe', embedUrl: `https://drive.google.com/file/d/${driveMatch[1]}/preview`, url };
    }

    const igMatch = url.match(/instagram\.com\/(reel|p|tv)\/([^/?#&]+)/i);
    if (igMatch) {
      return { type: 'iframe', embedUrl: `https://www.instagram.com/${igMatch[1]}/${igMatch[2]}/embed/`, url };
    }

    if (/facebook\.com|fb\.watch/i.test(url)) {
      return {
        type: 'iframe',
        embedUrl: `https://www.facebook.com/plugins/video.php?href=${encodeURIComponent(url)}&show_text=false&autoplay=true`,
        url
      };
    }

    if (/runwayml\.com|pika\.art|klingai\.com|lumalabs\.ai|heygen\.com|synthesia\.io/i.test(url)) {
      return { type: 'iframe', embedUrl: url, url };
    }

    return { type: 'external_card', platform: 'External Source', url };
  }

  function destroyPlayer(container) {
    if (activeHls) {
      activeHls.destroy();
      activeHls = null;
    }
    if (container) container.innerHTML = '';
  }

  function render(container, videoObj, options = {}) {
    if (!container || !videoObj) return;
    destroyPlayer(container);

    const media = classifyMedia(videoObj.url);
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
        <span class="ls-external-badge">${escapeHtml(media.platform)}</span>
        <h3>${escapeHtml(videoObj.title || 'Open Shared Link')}</h3>
        <p>Security policy ke karan yeh link direct external tab mein khulega.</p>
        <a href="${escapeHtml(media.url)}" target="_blank" rel="noopener noreferrer" class="ls-external-btn">
          Open in ${escapeHtml(media.platform)} ↗
        </a>
      </div>
    `;
  }

  function openShortsPlayer(modalEl, videos, startIndex = 0, callbacks = {}) {
    if (!modalEl || !videos.length) return;
    shortsState = {
      list: [...videos],
      currentIndex: startIndex,
      onNeedMore: callbacks.onNeedMore || null,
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
    if (titleEl) titleEl.textContent = item.title || '';

    render(stage, item, { autoplay: true, loop: true });

    if (
      shortsState.currentIndex >= shortsState.list.length - 2 &&
      typeof shortsState.onNeedMore === 'function' &&
      !shortsState.isFetchingMore
    ) {
      shortsState.isFetchingMore = true;
      Promise.resolve(shortsState.onNeedMore(shortsState.list.length))
        .then((more) => {
          if (Array.isArray(more) && more.length) shortsState.list.push(...more);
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
    shortsState.currentIndex = (shortsState.currentIndex - 1 + shortsState.list.length) % shortsState.list.length;
    renderActiveShort(modalEl);
  }

  function closeShortsPlayer(modalEl) {
    if (!modalEl) return;
    destroyPlayer(modalEl.querySelector('.shorts-stage'));
    modalEl.classList.remove('active');
  }

  function escapeHtml(str) {
    return String(str || '')
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;');
  }

  return {
    extractYouTubeId,
    getThumbnailUrl,
    classifyMedia,
    render,
    destroyPlayer,
    openShortsPlayer,
    nextShort,
    prevShort,
    closeShortsPlayer
  };
})();

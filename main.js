/* Repair540 — 共通 JavaScript */

const LINE_URL = 'https://line.me/R/ti/p/@121zxdau';
const GA4_MEASUREMENT_ID = 'G-VB6TQCK198';

function escapeHTML(value) {
  return String(value ?? '').replace(/[&<>"']/g, char => ({
    '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'
  }[char]));
}

// Reject protocol-relative URLs, backslashes and control characters as well as
// executable schemes. Call escapeHTML separately when building an attribute.
function safeURL(value) {
  const url = String(value ?? '').trim();
  if (!url || /[\u0000-\u0020\u007f\\]/.test(url) || url.startsWith('//')) return '';
  if (/^[a-z][a-z0-9+.-]*:/i.test(url)) {
    try { return new URL(url).protocol === 'https:' ? url : ''; } catch { return ''; }
  }
  return url;
}

function trackEvent(eventName, params = {}) {
  if (typeof window.gtag !== 'function') return;
  window.gtag('event', eventName, {
    page_path: window.location.pathname + window.location.search,
    page_title: document.title,
    ...params
  });
}

function getCleanText(text) {
  return (text || '').replace(/\s+/g, ' ').trim();
}

function trackLinkClick(link) {
  if (!link) return;

  const href = link.getAttribute('href') || '';
  const label = getCleanText(link.textContent).slice(0, 100);
  const commonParams = {
    link_text: label || link.getAttribute('aria-label') || '',
    link_url: href
  };

  if (href.startsWith('tel:')) {
    trackEvent('contact_click', {
      ...commonParams,
      contact_method: 'phone'
    });
    return;
  }

  if (href.includes('line.me')) {
    trackEvent('contact_click', {
      ...commonParams,
      contact_method: 'line'
    });
    return;
  }

  if (href.includes('instagram.com')) {
    trackEvent('social_click', {
      ...commonParams,
      social_platform: 'instagram'
    });
    return;
  }

  if (href.includes('youtube.com') || href.includes('youtu.be')) {
    trackEvent('social_click', {
      ...commonParams,
      social_platform: 'youtube'
    });
    return;
  }

  if (
    href.includes('google.com/maps') ||
    href.includes('maps.app.goo.gl') ||
    href.includes('goo.gl/maps')
  ) {
    trackEvent('location_click', {
      ...commonParams,
      destination: 'google_maps'
    });
    return;
  }

  if (/post\.html\?id=\d+/.test(href)) {
    const postId = new URL(href, window.location.href).searchParams.get('id') || '';
    trackEvent('blog_post_open', {
      ...commonParams,
      post_id: postId
    });
    return;
  }

  if (link.closest('.site-nav, .mobile-nav, .footer-nav, .footer-menu, .footer-grid')) {
    trackEvent('navigation_click', {
      ...commonParams,
      navigation_area: link.closest('.mobile-nav')
        ? 'mobile_nav'
        : link.closest('.site-nav')
          ? 'header_nav'
          : 'footer_nav'
    });
  }
}

function initAnalytics() {
  window.Repair540Analytics = {
    measurementId: GA4_MEASUREMENT_ID,
    trackEvent
  };

  document.addEventListener('click', (event) => {
    const faqButton = event.target.closest('.faq-question');
    if (faqButton) {
      const faqItem = faqButton.closest('.faq-item');
      if (faqItem && faqItem.classList.contains('active')) {
        trackEvent('faq_open', {
          faq_question: getCleanText(faqButton.textContent).slice(0, 120)
        });
      }
      return;
    }

    const link = event.target.closest('a');
    if (link) trackLinkClick(link);
  });
}

/* ── ハンバーガーメニュー ────────────────── */
(function () {
  const btn = document.getElementById('hamburger');
  const nav = document.getElementById('mobile-nav');
  if (!btn || !nav) return;

  btn.addEventListener('click', () => {
    const open = btn.classList.toggle('open');
    nav.classList.toggle('open', open);
    btn.setAttribute('aria-expanded', open);
    if (open) {
      trackEvent('menu_open', {
        menu_type: 'mobile_header'
      });
    }
  });

  document.addEventListener('click', (e) => {
    if (!btn.contains(e.target) && !nav.contains(e.target)) {
      btn.classList.remove('open');
      nav.classList.remove('open');
    }
  });
})();

/* ── アクティブナビ ──────────────────────── */
(function () {
  const page = location.pathname.split('/').pop() || 'index.html';
  document.querySelectorAll('.site-nav a, .mobile-nav a').forEach(a => {
    if (a.getAttribute('href') === page) a.classList.add('active');
  });
})();

/* ── タブ切り替え（menu.html） ───────────── */
function initTabs() {
  const btns = document.querySelectorAll('.tab-btn');
  const panels = document.querySelectorAll('.tab-panel');
  if (!btns.length) return;

  btns.forEach(btn => {
    btn.addEventListener('click', () => {
      btns.forEach(b => b.classList.remove('active'));
      panels.forEach(p => p.classList.remove('active'));
      btn.classList.add('active');
      const target = document.getElementById(btn.dataset.tab);
      if (target) target.classList.add('active');
      trackEvent('pricing_category_select', {
        category_name: getCleanText(btn.textContent)
      });
    });
  });
}

/* ── ブログ記事レンダリング（blog.html） ─── */
async function loadPosts() {
  const grid = document.getElementById('blog-grid');
  if (!grid) return;

  try {
    const res  = await fetch('posts.json');
    if (!res.ok) throw new Error(`記事データの取得に失敗しました（HTTP ${res.status}）`);
    const data = await res.json();
    if (!data || !Array.isArray(data.posts)) throw new Error('記事データの形式が正しくありません');
    const limit = parseInt(grid.dataset.limit || '', 10);
    const posts = data.posts
      .slice()
      .sort((a, b) => new Date(b.date) - new Date(a.date));
    const visiblePosts = Number.isFinite(limit) ? posts.slice(0, limit) : posts;

    if (visiblePosts.length === 0) {
      grid.innerHTML = '<p>現在、記事はありません。</p>';
      return;
    }

    grid.innerHTML = visiblePosts.map(post => {
      const date = new Date(post.date).toLocaleDateString('ja-JP', {
        year: 'numeric', month: 'long', day: 'numeric'
      });
      const postUrl = safeURL(post.url) || (post.slug
        ? `post.html?slug=${encodeURIComponent(post.slug)}`
        : `post.html?id=${encodeURIComponent(post.id)}`);
      const imageURL = safeURL(post.thumbImage);
      const thumb = imageURL
        ? `<img src="${escapeHTML(imageURL)}" alt="${escapeHTML(post.thumbAlt || post.title)}" loading="lazy">`
        : escapeHTML(post.emoji);
      return `
        <article class="blog-card">
          <div class="blog-thumb">${thumb}</div>
          <div class="blog-body">
            <div class="blog-meta">
              <span class="blog-cat">${escapeHTML(post.category)}</span>
              <span class="blog-date">${escapeHTML(date)}</span>
            </div>
            <h3>${escapeHTML(post.title)}</h3>
            <p>${escapeHTML(post.excerpt)}</p>
            <a href="${escapeHTML(postUrl)}" class="blog-more">続きを読む →</a>
          </div>
        </article>`;
    }).join('');
  } catch (e) {
    console.error('ブログ記事の読み込みに失敗しました:', e);
    grid.innerHTML = '<p>記事の読み込みに失敗しました。時間をおいてページを再読み込みしてください。</p>';
  }
}

/* ── 初期化 ──────────────────────────────── */
document.addEventListener('DOMContentLoaded', () => {
  initAnalytics();
  loadPosts();
});

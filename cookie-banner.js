/**
 * Soul Vibe Space — GDPR Cookie Banner
 * Lightweight, no dependencies, EN/RU/EL, localStorage
 */
(function () {
  'use strict';
  var STORE_KEY = 'svs_cookie_consent';
  var LANG_KEY  = 'svs_lang';
  var PRIVACY_COOKIES_URL = '/privacy#cookies';

  // Повторно открыть баннер (отозвать/изменить согласие): window.svsCookieSettings().
  window.svsCookieSettings = function () {
    try { localStorage.removeItem(STORE_KEY); } catch (e) {}
    var old = document.getElementById('svs-cookie-banner');
    if (!old) render();
  };

  var saved = null;
  try { saved = localStorage.getItem(STORE_KEY); } catch (e) {}
  if (saved) return; // already accepted/rejected

  var T = {
    en: {
      text: 'We use cookies to enable booking functionality and improve your experience.',
      accept: 'Accept all',
      reject: 'Reject optional',
      link: 'Learn more',
      label: 'Cookie consent',
    },
    ru: {
      text: 'Мы используем cookie, чтобы работала запись на занятия и сайт был удобнее.',
      accept: 'Принять все',
      reject: 'Только обязательные',
      link: 'Подробнее',
      label: 'Согласие на cookie',
    },
    el: {
      text: 'Χρησιμοποιούμε cookies για τη λειτουργία κρατήσεων και τη βελτίωση της εμπειρίας σας.',
      accept: 'Αποδοχή',
      reject: 'Μόνο απαραίτητα',
      link: 'Μάθετε περισσότερα',
      label: 'Συναίνεση για cookies',
    },
  };

  function getLang() {
    try { return (localStorage.getItem(LANG_KEY) || 'en').toLowerCase(); } catch(e) { return 'en'; }
  }

  // Язык до того, как i18n.js (init на DOMContentLoaded) сохранит выбор: ?lang=, путь /ru/, сохранённый.
  // Нужен только для раннего показа (#210); итоговый текст после svs:langchange — как раньше, getLang().
  function earlyLang() {
    try {
      var q = (new URLSearchParams(location.search).get('lang') || '').toLowerCase();
      if (q === 'en' || q === 'ru') return q;
    } catch (e) {}
    var p = location.pathname || '/';
    if (p === '/ru' || p.indexOf('/ru/') === 0) return 'ru';
    return getLang();
  }

  function render(langOverride) {
    var lang = langOverride || getLang();
    var t = T[lang] || T.en;

    var banner = document.createElement('div');
    banner.id = 'svs-cookie-banner';
    banner.setAttribute('role', 'dialog');
    banner.setAttribute('aria-label', t.label);
    banner.style.cssText = [
      'position:fixed', 'bottom:0', 'left:0', 'right:0', 'z-index:99999',
      'background:var(--surface, #1a1a2e)', 'color:var(--text, #f0f0f0)',
      'border-top:1px solid var(--border, rgba(255,255,255,.1))',
      'padding:16px 24px', 'display:flex', 'align-items:center',
      'gap:16px', 'flex-wrap:wrap',
      'font-family:inherit', 'font-size:14px', 'line-height:1.5',
      'box-shadow:0 -4px 24px rgba(0,0,0,.3)',
    ].join(';');

    var msg = document.createElement('p');
    msg.style.cssText = 'margin:0;flex:1;min-width:200px';
    // "Learn more" opens the cookies section of the Privacy Policy.
    msg.innerHTML = t.text + ' <a href="' + PRIVACY_COOKIES_URL + '" style="color:var(--accent,#9b7ab8);text-decoration:underline">' + t.link + '</a>.';

    var btnWrap = document.createElement('div');
    btnWrap.style.cssText = 'display:flex;gap:8px;flex-shrink:0';

    var btnAccept = document.createElement('button');
    btnAccept.textContent = t.accept;
    btnAccept.style.cssText = [
      'background:var(--accent,#6b4fa0)', 'color:#fff', 'border:none',
      'padding:8px 16px', 'border-radius:6px', 'cursor:pointer',
      'font-size:13px', 'font-weight:600', 'white-space:nowrap',
    ].join(';');

    var btnReject = document.createElement('button');
    btnReject.textContent = t.reject;
    btnReject.style.cssText = [
      'background:transparent', 'color:var(--text-secondary,#aaa)',
      'border:1px solid var(--border,rgba(255,255,255,.15))',
      'padding:8px 16px', 'border-radius:6px', 'cursor:pointer',
      'font-size:13px', 'white-space:nowrap',
    ].join(';');

    function dismiss(value) {
      try { localStorage.setItem(STORE_KEY, value); } catch(e) {}
      document.body.removeChild(banner);
      // analytics.js (GA4 + Consent Mode) слушает это событие.
      try { window.dispatchEvent(new CustomEvent('svs:consent', { detail: value })); } catch(e) {}
    }

    btnAccept.addEventListener('click', function () { dismiss('all'); });
    btnReject.addEventListener('click', function () { dismiss('essential'); });

    btnWrap.appendChild(btnReject);
    btnWrap.appendChild(btnAccept);
    banner.appendChild(msg);
    banner.appendChild(btnWrap);
    document.body.appendChild(banner);

    // Тексты на языке страницы, когда i18n.js его определил (или пользователь переключил).
    window.addEventListener('svs:langchange', function () {
      if (!banner.parentNode) return;
      var tt = T[getLang()] || T.en;
      banner.setAttribute('aria-label', tt.label);
      msg.innerHTML = tt.text + ' <a href="' + PRIVACY_COOKIES_URL + '" style="color:var(--accent,#9b7ab8);text-decoration:underline">' + tt.link + '</a>.';
      btnAccept.textContent = tt.accept;
      btnReject.textContent = tt.reject;
    });
  }

  // #210: скрипт подключён с async в конце <body> — показываем плашку сразу, не дожидаясь
  // DOMContentLoaded (иначе она ждёт все defer-скрипты и на телефоне появляется через секунды).
  if (document.readyState === 'loading' && document.body) {
    render(earlyLang());
  } else if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', function () { render(); });
  } else {
    render();
  }
})();

/**
 * Soul Vibe Space — Welcome banner for the new studio website.
 * Shown once per device on public pages (never on /account, /payment, /admin, /404),
 * waits for the cookie banner to close, defers PWA install prompt to the next visit,
 * and auto-retires after END_AT.
 */
(function () {
  'use strict';
  var SEEN_KEY = 'svs_new_site_welcome_v1';
  var SESS_KEY = 'svs_welcome_session';
  var END_AT = Date.parse('2027-01-31T23:59:59Z');
  var SKIP = ['/account', '/account.html', '/payment', '/payment.html', '/auth-callback', '/auth-callback.html', '/404', '/404.html'];

  function cleanPath() {
    var p = (location.pathname || '/').replace(/\/+$/, '') || '/';
    return p;
  }
  function skippedPage() {
    var p = cleanPath();
    return p.indexOf('/admin') === 0 || SKIP.indexOf(p) !== -1;
  }
  function getStore(s, k) { try { return s.getItem(k); } catch (_) { return null; } }
  function setStore(s, k, v) { try { s.setItem(k, v); } catch (_) {} }
  function esc(s) { return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }
  function t(key, fb) {
    if (window.SVS_I18N && typeof SVS_I18N.t === 'function') {
      var v = SVS_I18N.t(key);
      if (v && v !== key) return v;
    }
    return fb;
  }

  function isStandalone() {
    return (window.matchMedia && window.matchMedia('(display-mode: standalone)').matches) || window.navigator.standalone === true;
  }

  function isDesktop() {
    if (isStandalone()) return false;
    if (window.matchMedia && window.matchMedia('(max-width: 900px)').matches) return false;
    if (!window.matchMedia && window.innerWidth <= 900) return false;
    if (/Android|iPhone|iPad|iPod|Mobile/i.test(navigator.userAgent || '')) return false;
    return true;
  }

  function shouldShowBase() {
    if (isStandalone()) return false;
    if (Date.now() > END_AT) return false;
    if (skippedPage()) return false;
    if (getStore(localStorage, SEEN_KEY) === '1') return false;
    if (getStore(localStorage, 'svs_token')) return false;
    return true;
  }

  function shouldShow() {
    return isDesktop() && shouldShowBase();
  }

  var stripEl = null;
  function fillStrip(el) {
    el.innerHTML =
      '<a class="svs-welcome-strip-link" href="/account" data-w-account>' +
        esc(t('welcome_strip', 'New website · Sign in with your usual email →')) +
      '</a>' +
      '<button type="button" class="svs-welcome-strip-close" data-w-close aria-label="' + esc(t('welcome_close', 'Close')) + '">' +
        '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M6 6l12 12M18 6 6 18"/></svg>' +
      '</button>';
  }

  function mountMobileStrip() {
    // Заготовку (#210) ставит скрипт в шапке (tools/header.html) ещё до загрузки страницы,
    // чтобы место под полоску было сразу. Здесь её заполняем или убираем, если полоска не нужна.
    var pending = document.getElementById('svs-welcome-strip');
    if (stripEl) return;
    if (isDesktop() || !shouldShowBase()) {
      if (pending && pending.parentNode) pending.parentNode.removeChild(pending);
      return;
    }
    var header = document.querySelector('header.header, header');
    stripEl = pending || document.createElement('div');
    stripEl.id = 'svs-welcome-strip';
    stripEl.className = 'svs-welcome-strip';
    stripEl.removeAttribute('aria-hidden');
    stripEl.setAttribute('role', 'region');
    stripEl.setAttribute('aria-label', t('welcome_badge', 'New website'));
    fillStrip(stripEl);
    stripEl.addEventListener('click', function (e) {
      if (e.target.closest && e.target.closest('[data-w-close]')) {
        setStore(localStorage, SEEN_KEY, '1');
        if (stripEl && stripEl.parentNode) stripEl.parentNode.removeChild(stripEl);
        stripEl = null;
      } else if (e.target.closest && e.target.closest('[data-w-account]')) {
        setStore(localStorage, SEEN_KEY, '1');
      }
    });
    window.addEventListener('svs:langchange', function () {
      if (stripEl) fillStrip(stripEl);
    });
    if (pending) {
      // уже на месте, сразу под шапкой
    } else if (header && header.parentNode) {
      header.parentNode.insertBefore(stripEl, header.nextSibling);
    } else if (document.body) {
      document.body.insertBefore(stripEl, document.body.firstChild);
    }
  }

  var backdrop = null;
  function fillCard(card) {
    card.innerHTML =
      '<button type="button" class="svs-welcome-close" data-w-close aria-label="' + esc(t('welcome_close', 'Close')) + '">' +
        '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M6 6l12 12M18 6 6 18"/></svg>' +
      '</button>' +
      '<p class="svs-welcome-badge">' + esc(t('welcome_badge', 'New website')) + '</p>' +
      '<h2 class="svs-welcome-title" id="svsWelcomeTitle">' + esc(t('welcome_title', 'Welcome to the new Soul Vibe Space website')) + '</h2>' +
      '<p class="svs-welcome-lead">' + esc(t('welcome_lead', 'The schedule, class booking and your VIBES balance are now all in one place.')) + '</p>' +
      '<p class="svs-welcome-note">' + esc(t('welcome_returning', 'Already practise with us? Sign in with a code sent to your usual email — no password needed. Your Class Pass and VIBES will appear automatically.')) + '</p>' +
      '<div class="svs-welcome-actions">' +
        '<a class="svs-welcome-btn svs-welcome-btn--primary" href="/account" data-w-account>' + esc(t('welcome_cta_account', 'Sign in to my account')) + '</a>' +
        '<button type="button" class="svs-welcome-btn svs-welcome-btn--ghost" data-w-close>' + esc(t('welcome_cta_explore', 'Explore the site')) + '</button>' +
      '</div>';
  }

  function closeBanner() {
    setStore(localStorage, SEEN_KEY, '1');
    if (!backdrop) return;
    var el = backdrop;
    backdrop = null;
    el.classList.remove('is-in');
    setTimeout(function () { if (el.parentNode) el.parentNode.removeChild(el); }, 250);
  }

  function openBanner() {
    if (backdrop || !shouldShow() || document.getElementById('svs-cookie-banner')) return;
    setStore(sessionStorage, SESS_KEY, '1');
    backdrop = document.createElement('div');
    backdrop.id = 'svs-welcome-backdrop';
    backdrop.className = 'svs-welcome-backdrop';
    backdrop.setAttribute('role', 'dialog');
    backdrop.setAttribute('aria-modal', 'true');
    backdrop.setAttribute('aria-labelledby', 'svsWelcomeTitle');

    var card = document.createElement('div');
    card.className = 'svs-welcome-card';
    fillCard(card);
    backdrop.appendChild(card);

    backdrop.addEventListener('click', function (e) {
      if (e.target === backdrop) { closeBanner(); return; }
      if (e.target.closest && e.target.closest('[data-w-close]')) { closeBanner(); return; }
      if (e.target.closest && e.target.closest('[data-w-account]')) { setStore(localStorage, SEEN_KEY, '1'); }
    });
    document.addEventListener('keydown', function onEsc(e) {
      if (e.key === 'Escape' && backdrop) { document.removeEventListener('keydown', onEsc); closeBanner(); }
    });
    window.addEventListener('svs:langchange', function () {
      if (backdrop) { var c = backdrop.querySelector('.svs-welcome-card'); if (c) fillCard(c); }
    });

    document.body.appendChild(backdrop);
    requestAnimationFrame(function () { requestAnimationFrame(function () { if (backdrop) backdrop.classList.add('is-in'); }); });
  }

  function init() {
    if (!isDesktop()) {
      mountMobileStrip();
      return;
    }
    var pendingStrip = document.getElementById('svs-welcome-strip');
    if (pendingStrip && pendingStrip.parentNode) pendingStrip.parentNode.removeChild(pendingStrip);
    if (!shouldShow()) return;
    if (document.getElementById('svs-cookie-banner')) {
      window.addEventListener('svs:consent', function onConsent() {
        window.removeEventListener('svs:consent', onConsent);
        setTimeout(openBanner, 900);
      });
    } else {
      setTimeout(openBanner, 1200);
    }
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', init);
  } else {
    init();
  }
})();

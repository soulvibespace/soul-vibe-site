/**
 * Soul Vibe Space — Auth Modal
 * Inline Sign In / Register modal on the main page
 * Connects to backend → Simplybook
 */

var API_BASE = window.SVS_API_BASE
  || (location.hostname === 'localhost' || location.hostname === '127.0.0.1'
      ? 'http://localhost:3001'
      : 'https://soul-vibe-api.onrender.com');

const TOKEN_KEY = 'svs_token';

// ── Token helpers ─────────────────────────────────────────────────
function getToken()       { try { return window['local'+'Storage'].getItem(TOKEN_KEY); } catch { return null; } }
function saveToken(t)     { try { window['local'+'Storage'].setItem(TOKEN_KEY, t); } catch {} }
function clearToken()     { try { window['local'+'Storage'].removeItem(TOKEN_KEY); } catch {} }
function parseJWT(token)  {
  try {
    // base64url → UTF-8 JSON (names may be Cyrillic/Greek)
    return JSON.parse(decodeURIComponent(Array.prototype.map.call(atob(token.split('.')[1].replace(/-/g,'+').replace(/_/g,'/')), function (c) { return '%' + ('00' + c.charCodeAt(0).toString(16)).slice(-2); }).join('')));
  } catch { return null; }
}
function isTokenValid(t) {
  if (!t) return false;
  const p = parseJWT(t);
  return p && p.exp && p.exp * 1000 > Date.now();
}

// ── AuthModal ─────────────────────────────────────────────────────
const AuthModal = (() => {
  let _modal, _backdrop, _closeBtn;
  let _initialized = false;

  function _init() {
    if (_initialized) return;
    _initialized = true;
    _modal    = document.getElementById('authModal');
    _backdrop = document.getElementById('authModalBackdrop');
    _closeBtn = document.getElementById('authModalClose');

    if (_closeBtn)  _closeBtn.addEventListener('click', close);
    if (_backdrop)  _backdrop.addEventListener('click', close);
    document.addEventListener('keydown', e => {
      if (e.key === 'Escape' && _modal && !_modal.hidden) close();
    });

    // Login form submit
    document.getElementById('authLoginForm')?.addEventListener('submit', async e => {
      e.preventDefault();
      await _handleLogin();
    });

    // Register form submit
    document.getElementById('authRegisterForm')?.addEventListener('submit', async e => {
      e.preventDefault();
      await _handleRegister();
    });

    _mountEmailCode();
  }

  // Main way in: a one-time code by email (email-login.js). Google stays below it,
  // the old password tabs open from the small «Войти по паролю» link at the bottom.
  function _mountEmailCode() {
    const body = _modal && _modal.querySelector('.auth-modal-body');
    const tabs = document.getElementById('authTabs');
    if (!body || !tabs || !window.SVSEmailLogin) return;
    const host = document.createElement('div');
    host.className = 'svs-ec';
    host.id = 'authEmailCode';
    const divider = document.createElement('div');
    divider.className = 'auth-divider svs-ec-divider';
    divider.innerHTML = '<span data-i18n="auth_or">' + _t('auth_or', 'or') + '</span>';
    const footer = document.createElement('div');
    footer.className = 'svs-ec-footer';
    body.insertBefore(host, tabs);
    body.insertBefore(divider, tabs);
    body.appendChild(footer);
    const googleWrap = body.querySelector('.google-signin-wrap');
    const googleDivider = googleWrap && googleWrap.querySelector('.auth-divider');
    // In code mode Google sits right under the code form, so its own «or» moves above it.
    if (googleWrap) body.insertBefore(googleWrap, divider.nextSibling);
    const pwParts = [tabs, document.getElementById('authLoginForm'), document.getElementById('authRegisterForm')].filter(Boolean);
    pwParts.forEach(el => el.classList.add('svs-ec-pw'));
    SVSEmailLogin.mount(host, {
      cls: { field: 'form-group', label: 'form-label', input: 'form-input', button: 'btn-auth', error: 'auth-error' },
      footer,
      onModeChange(m) {
        // m: 'code' (main), 'forgot' (reset form inside the widget), 'password' (old tabs)
        const pw = m === 'password';
        _clearMessages();
        pwParts.forEach(el => { el.hidden = !pw; });
        divider.hidden = m !== 'code';
        if (googleWrap) {
          googleWrap.hidden = m === 'forgot' || m === 'profile';
          if (googleDivider) googleDivider.hidden = !pw;   // its «or» separates Google from the password form
          body.insertBefore(googleWrap, pw ? tabs.nextSibling : divider.nextSibling);
        }
        if (pw) switchTab('login');
      },
      onSuccess(token, client) {
        saveToken(token);
        _onAuthSuccess(client);
      },
    });
  }

  function open(tab = 'login') {
    _init();
    if (!_modal) return;
    _modal.hidden = false;
    document.body.style.overflow = 'hidden';
    switchTab(tab);
    _clearMessages();
  }

  function close() {
    if (!_modal) return;
    _modal.hidden = true;
    document.body.style.overflow = '';
  }

  function switchTab(tab) {
    const loginForm    = document.getElementById('authLoginForm');
    const registerForm = document.getElementById('authRegisterForm');
    const loginTab     = document.getElementById('authTabLogin');
    const registerTab  = document.getElementById('authTabRegister');
    if (!loginForm) return;

    if (tab === 'login') {
      loginForm.style.display    = '';
      registerForm.style.display = 'none';
      loginTab?.classList.add('active');
      registerTab?.classList.remove('active');
    } else {
      loginForm.style.display    = 'none';
      registerForm.style.display = '';
      loginTab?.classList.remove('active');
      registerTab?.classList.add('active');
    }
    _clearMessages();
  }

  function togglePw(inputId, btn) {
    const input = document.getElementById(inputId);
    if (!input) return;
    input.type = input.type === 'password' ? 'text' : 'password';
  }

  function _showError(msg) {
    const el = document.getElementById('authModalError');
    if (!el) return;
    el.textContent = msg;
    el.classList.toggle('visible', !!msg);
  }

  function _showSuccess(msg) {
    const el = document.getElementById('authModalSuccess');
    if (!el) return;
    el.textContent = msg;
    el.classList.toggle('visible', !!msg);
  }

  function _clearMessages() {
    _showError('');
    _showSuccess('');
  }

  async function _handleLogin() {
    const email    = document.getElementById('authLoginEmail')?.value.trim();
    const password = document.getElementById('authLoginPassword')?.value;
    const btn      = document.getElementById('authLoginBtn');

    if (!email || !password) return _showError('Please enter email and password');

    btn.disabled = true;
    btn.textContent = '...';
    _clearMessages();

    try {
      const res  = await fetch(`${API_BASE}/api/auth/login`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email, password })
      });
      const data = await res.json();

      if (!res.ok) throw new Error(data.error || 'Login failed');

      saveToken(data.token);
      _onAuthSuccess(data.client);

    } catch (err) {
      _showError(err.message);
    } finally {
      btn.disabled = false;
      btn.textContent = btn.getAttribute('data-i18n') === 'acc_tab_login' ? 'Sign In' : 'Sign In';
    }
  }

  async function _handleRegister() {
    const name     = document.getElementById('authRegName')?.value.trim();
    const email    = document.getElementById('authRegEmail')?.value.trim();
    const phone    = document.getElementById('authRegPhone')?.value.trim();
    const password = document.getElementById('authRegPassword')?.value;
    const termsEl       = document.getElementById('authRegTerms');
    const newsletterEl  = document.getElementById('authRegNewsletter');
    const btn      = document.getElementById('authRegBtn');

    const vErr = window.SVS_REG ? SVS_REG.validate({ name, email, phone, password }) : ((!name || !email || !phone || !password) ? _t('err_fill_required', 'Please fill in all fields') : '');
    if (vErr) return _showError(vErr);
    if (!termsEl || !termsEl.checked) return _showError(_t('err_terms_required', 'Please agree to the Terms & Conditions and Privacy Policy to continue.'));

    const newsletter_consent = !!(newsletterEl && newsletterEl.checked);
    const terms_accepted     = !!(termsEl && termsEl.checked);
    const consent_timestamp  = new Date().toISOString();
    const consent_version    = (window.SVS_LEGAL_VERSION || '2026-05-24');
    const consent_locale     = (document.documentElement.lang || 'en');

    btn.disabled = true;
    btn.textContent = '...';
    _clearMessages();

    try {
      const res  = await fetch(`${API_BASE}/api/auth/register`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          name, email, phone, password,
          terms_accepted,
          newsletter_consent,
          consent_timestamp,
          consent_version,
          consent_locale
        })
      });
      const data = await res.json().catch(() => ({}));

      if (!res.ok) throw Object.assign(new Error(data.error || 'Registration failed'), { api: data });

      saveToken(data.token);
      _onAuthSuccess(data.client);

    } catch (err) {
      _showError(window.SVS_REG ? SVS_REG.serverError(err.api, !err.api) : (_registerErrMsg(err.api && err.api.code) || err.message));
    } finally {
      btn.disabled = false;
      btn.textContent = _t('acc_tab_register', 'Create Account');
    }
  }

  // Two register outcomes need a friendly, translated explanation rather than the
  // raw English text from the API: the email is already known to the studio, and
  // the phone number does not match the one on that record.
  function _registerErrMsg(code) {
    if (!code) return null;
    const lang = (document.documentElement.lang || 'en').slice(0, 2);
    const msgs = {
      en: {
        exists: 'This email is already in our system. Try signing in on the Sign In tab, or write to us and we will help.',
        exists_phone_mismatch: 'You are already in our studio records. Enter the phone number the studio has on file and we will link this email to your existing card — or sign in with your existing password.'
      },
      ru: {
        exists: 'Этот email уже есть в нашей системе. Попробуйте войти на вкладке «Вход» или напишите нам — поможем.',
        exists_phone_mismatch: 'Вы уже есть в базе студии. Введите телефон, который указан у нас в карточке, — и мы свяжем этот email с вашей карточкой. Или войдите со своим паролем.'
      },
      el: {
        exists: 'Αυτό το email υπάρχει ήδη στο σύστημά μας. Δοκιμάστε σύνδεση στην καρτέλα «Σύνδεση» ή γράψτε μας.',
        exists_phone_mismatch: 'Βρίσκεστε ήδη στα αρχεία του στούντιο. Συμπληρώστε το τηλέφωνο που έχουμε καταγεγραμμένο και θα συνδέσουμε αυτό το email με την καρτέλα σας.'
      }
    };
    return (msgs[lang] || msgs.en)[code] || null;
  }

  function _t(key, fallback) {
    try { return (window.SVS_I18N ? SVS_I18N.t(key) : null) || fallback; }
    catch { return fallback; }
  }

  function _onAuthSuccess(client) {
    const firstName = (client?.name || '').split(' ')[0] || 'User';

    // Update header button
    _updateHeaderBtn(firstName, true);

    // Close auth modal
    close();

    // Resume a booking that was interrupted by sign-in; otherwise the visitor
    // signed in from the header icon — take them to their account.
    setTimeout(() => svsAfterSignIn(), 300);
  }

  return { open, close, switchTab, togglePw };
})();

// After a successful sign-in from the header: continue an interrupted booking
// (it is saved in localStorage before the sign-in screen opens), otherwise open
// the account page — not the booking window.
async function svsAfterSignIn() {
  // /payment: show the status of the payment the visitor just signed in for (payment-result.js).
  if (window.SVSPaymentResult) { SVSPaymentResult.refresh(); return; }
  // /pricing: continue an online purchase that was waiting for sign-in (buy-online.js).
  if (window.SVSBuyOnline && SVSBuyOnline.resumePending) {
    try { if (await SVSBuyOnline.resumePending()) return; } catch (_) {}
  }
  if (typeof BookingModal !== 'undefined' && BookingModal.resumePendingBooking) {
    try { if (await BookingModal.resumePendingBooking()) return; } catch (_) {}
  }
  if (/^\/account(\.html)?$/.test(location.pathname)) location.reload();
  else location.href = '/account';
}

// ── Google Sign-In callback (global) ─────────────────────────────
async function handleGoogleSignIn(response) {
  const idToken = response.credential;

  let name = '', email = '';
  try {
    const p = JSON.parse(decodeURIComponent(Array.prototype.map.call(atob(idToken.split('.')[1].replace(/-/g,'+').replace(/_/g,'/')), function (c) { return '%' + ('00' + c.charCodeAt(0).toString(16)).slice(-2); }).join('')));
    name  = p.name  || '';
    email = p.email || '';
  } catch {}

  // Read consents only if the auth modal is actually on screen showing the
  // register tab. Without the visibility check a Google sign-in started from the
  // booking modal was treated as a registration, then blocked on an unchecked
  // terms box whose error message was written into the hidden auth modal — so
  // nothing at all appeared to happen.
  const authModalEl  = document.getElementById('authModal');
  const authVisible  = !!(authModalEl && !authModalEl.hidden);
  const termsEl      = document.getElementById('authRegTerms');
  const newsletterEl = document.getElementById('authRegNewsletter');
  const registerForm = document.getElementById('authRegisterForm');
  const isRegister   = authVisible && registerForm && registerForm.style.display !== 'none';

  if (isRegister && (!termsEl || !termsEl.checked)) {
    _showGoogleError((window.SVS_I18N ? SVS_I18N.t('err_terms_required') : null)
      || 'Please agree to the Terms & Conditions and Privacy Policy to continue.');
    return;
  }

  const consentPayload = isRegister ? {
    terms_accepted: !!(termsEl && termsEl.checked),
    newsletter_consent: !!(newsletterEl && newsletterEl.checked),
    consent_timestamp: new Date().toISOString(),
    consent_version: (window.SVS_LEGAL_VERSION || '2026-05-24'),
    consent_locale: (document.documentElement.lang || 'en')
  } : {};

  try {
    const res  = await fetch(`${API_BASE}/api/auth/google`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ id_token: idToken, ...consentPayload })
    });
    const data = await res.json().catch(() => ({}));

    if (res.status === 409) throw new Error(_googleMsg('exists', data.error));
    // New client: the open window asks for the phone and continues from there.
    if (res.ok && data.needs_profile && window.SVSEmailLogin) {
      SVSEmailLogin.startGoogleProfile(data);
      if (!authVisible && !_bookingModalOpen()) AuthModal.open('login');
      return;
    }
    if (!res.ok || !data.token) throw new Error(_googleMsg('failed'));

    saveToken(data.token);
    const clientName = data.client?.name || name;

    _updateHeaderBtn(clientName.split(' ')[0], true);
    AuthModal.close();

    setTimeout(() => svsAfterSignIn(), 300);

  } catch (err) {
    // A network or CORS failure surfaces as the terse "Failed to fetch".
    const msg = /failed to fetch|networkerror|load failed/i.test(err.message || '')
      ? _googleMsg('network')
      : (err.message || _googleMsg('failed'));
    _showGoogleError(msg);
  }
}

function _bookingModalOpen() {
  const m = document.getElementById('bookingModal');
  return !!(m && !m.hidden);
}

// Back from Google as a new client: reopen the window the visitor left — the booking with the
// chosen class, or the sign-in window. The phone step itself is already in email-login.js.
function svsOpenGoogleProfile() {
  let from = null, p = null;
  try { from = sessionStorage.getItem(SVS_G_FROM_KEY); sessionStorage.removeItem(SVS_G_FROM_KEY); } catch (_) {}
  try { p = JSON.parse(localStorage.getItem('svs_pending_booking') || 'null'); } catch (_) {}
  if (from === 'booking' && p && p.service_id && p.date && p.time && typeof BookingModal !== 'undefined') {
    BookingModal.open(p.service_id, p.date, p.time);
    return;
  }
  AuthModal.open('login');
}

// ── Google Identity Services setup ──────────────────────────────
// Google is initialised from JavaScript rather than from a #g_id_onload element
// so that an error_callback can be attached. Without it, failures inside Google's
// own code — a blocked popup window above all, which is the default setting in
// Safari on iPhone — are completely silent: the sign-in callback simply never
// runs and the visitor sees nothing happen at all.
function svsGoogleClientId() {
  const el = document.getElementById('svsGoogleConfig') || document.getElementById('g_id_onload');
  return (el && el.getAttribute('data-client_id'))
    || '201608741686-96ngo0j9vg3190g6satnoaj7e452km4j.apps.googleusercontent.com';
}

// ── Popup-free Google sign-in (full-page redirect) ────────────────────
// Google Identity Services signs people in through a popup window. Safari on
// iPhone blocks popups by default and several Android browsers do too, so that
// path silently does nothing on a lot of phones. A full-page redirect to Google
// has no popup at all and works in every browser - but Google only allows it
// once our return address is registered on the OAuth client, so the API tells us
// whether it is usable before we offer it.
var SVS_G_NONCE_KEY  = 'svs_g_nonce';
var SVS_G_STATE_KEY  = 'svs_g_state';
var SVS_G_RETURN_KEY = 'svs_g_return';
var SVS_G_SIGNAL_KEY = 'svs_g_signal';
var SVS_G_READY_KEY  = 'svs_g_redirect_ready';
var SVS_G_FROM_KEY   = 'svs_g_from';

function svsGoogleRedirectUri() {
  return location.origin + '/auth-callback.html';
}

// Resolves to true when the redirect flow can be used. Cached per browser tab.
function svsGoogleRedirectReady() {
  if (window.__svsGRedirect) return window.__svsGRedirect;

  window.__svsGRedirect = new Promise((resolve) => {
    let cached = null;
    try { cached = sessionStorage.getItem(SVS_G_READY_KEY); } catch (_) {}
    if (cached === '1') return resolve(true);
    if (cached === '0') return resolve(false);

    const done = (val) => {
      try { sessionStorage.setItem(SVS_G_READY_KEY, val ? '1' : '0'); } catch (_) {}
      resolve(val);
    };

    // Never let a slow or sleeping API hold up the sign-in UI.
    const timer = setTimeout(() => resolve(false), 6000);

    fetch(`${API_BASE}/api/auth/google/redirect-ready?redirect_uri=`
      + encodeURIComponent(svsGoogleRedirectUri()))
      .then(r => r.json())
      .then(d => { clearTimeout(timer); done(!!(d && d.ready)); })
      .catch(() => { clearTimeout(timer); resolve(false); });
  });

  return window.__svsGRedirect;
}

function svsRandomToken() {
  try {
    const a = new Uint8Array(16);
    crypto.getRandomValues(a);
    return Array.from(a, b => b.toString(16).padStart(2, '0')).join('');
  } catch (_) {
    return String(Date.now()) + Math.random().toString(16).slice(2);
  }
}

// Leaves the site for Google and comes back to /auth-callback.html.
function svsGoogleRedirectSignIn() {
  const nonce = svsRandomToken();
  const state = svsRandomToken();
  try {
    sessionStorage.setItem(SVS_G_NONCE_KEY, nonce);
    sessionStorage.setItem(SVS_G_STATE_KEY, state);
    sessionStorage.setItem(SVS_G_RETURN_KEY, location.pathname + location.search);
    sessionStorage.setItem(SVS_G_FROM_KEY, _bookingModalOpen() ? 'booking' : 'auth');
  } catch (_) {}

  // Remember the chosen class and time so the booking continues after Google.
  if (typeof BookingModal !== 'undefined' && BookingModal._savePendingForRedirect) {
    try { BookingModal._savePendingForRedirect(); } catch (_) {}
  }

  const url = 'https://accounts.google.com/o/oauth2/v2/auth?' + new URLSearchParams({
    client_id:     svsGoogleClientId(),
    response_type: 'id_token',
    scope:         'openid email profile',
    redirect_uri:  svsGoogleRedirectUri(),
    nonce:         nonce,
    state:         state,
    prompt:        'select_account',
    hl:            document.documentElement.getAttribute('lang') || 'en'
  }).toString();

  location.assign(url);
}

// Our own Google-branded button, used when the redirect flow is active.
function svsGoogleButtonHtml(label) {
  return '<button type="button" class="svs-google-btn" onclick="svsGoogleRedirectSignIn()">'
    + '<svg width="18" height="18" viewBox="0 0 24 24" xmlns="http://www.w3.org/2000/svg" aria-hidden="true">'
    + '<path d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92c-.26 1.37-1.04 2.53-2.21 3.31v2.77h3.57c2.08-1.92 3.28-4.74 3.28-8.09z" fill="#4285F4"/>'
    + '<path d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.57-2.77c-.98.66-2.23 1.06-3.71 1.06-2.86 0-5.29-1.93-6.16-4.53H2.18v2.84C3.99 20.53 7.7 23 12 23z" fill="#34A853"/>'
    + '<path d="M5.84 14.09c-.22-.66-.35-1.36-.35-2.09s.13-1.43.35-2.09V7.07H2.18C1.43 8.55 1 10.22 1 12s.43 3.45 1.18 4.93l3.66-2.84z" fill="#FBBC05"/>'
    + '<path d="M12 5.38c1.62 0 3.06.56 4.21 1.64l3.15-3.15C17.45 2.09 14.97 1 12 1 7.7 1 3.99 3.47 2.18 7.07l3.66 2.84c.87-2.6 3.3-4.53 6.16-4.53z" fill="#EA4335"/>'
    + '</svg><span>' + label + '</span></button>';
}

function svsGoogleButtonLabel() {
  const lang = (window.SVS_I18N && SVS_I18N.getLang && SVS_I18N.getLang())
    || document.documentElement.getAttribute('lang') || 'en';
  return { en: 'Continue with Google', ru: 'Войти через Google', el: 'Συνέχεια με Google' }[lang]
    || 'Continue with Google';
}

function svsInitGoogle() {
  const gid = window.google && window.google.accounts && window.google.accounts.id;
  if (!gid) return false;
  if (window.__svsGoogleInit) return true;

  gid.initialize({
    client_id: svsGoogleClientId(),
    callback: (response) => handleGoogleSignIn(response),
    error_callback: (err) => {
      const type = (err && err.type) || 'unknown';
      _showGoogleError(_googleErrMsg(type));
    },
    auto_select: false,
    cancel_on_tap_outside: true
  });

  window.__svsGoogleInit = true;
  return true;
}

// Render a Google sign-in button into every slot the page provides: our own
// redirect button when the redirect flow is available, Google's own otherwise.
function svsRenderGoogleButtons() {
  svsGoogleRedirectReady().then(redirect => {
    if (redirect) {
      document.querySelectorAll('.g_id_signin').forEach(slot => {
        if (slot.dataset.svsRendered === 'redirect') return;
        slot.innerHTML = svsGoogleButtonHtml(svsGoogleButtonLabel());
        slot.dataset.svsRendered = 'redirect';
      });
      return;
    }
    svsRenderGsiButtons();
  });
}

function svsRenderGsiButtons() {
  const gid = window.google && window.google.accounts && window.google.accounts.id;
  if (!gid || !svsInitGoogle()) return;

  document.querySelectorAll('.g_id_signin').forEach(slot => {
    if (slot.dataset.svsRendered) return;
    try {
      const avail = Math.floor(((slot.parentElement && slot.parentElement.clientWidth) || (window.innerWidth - 40)) - 8);
      const btnWidth = Math.max(240, Math.min(360, avail > 0 ? avail : 316));
      gid.renderButton(slot, {
        type: 'standard',
        theme: 'outline',
        size: 'large',
        text: 'continue_with',
        shape: 'rectangular',
        logo_alignment: 'left',
        width: btnWidth,
        locale: document.documentElement.getAttribute('lang') || 'en'
      });
      slot.dataset.svsRendered = 'gsi';
    } catch (_) {}
  });
}

// ── Google sign-in messages ──────────────────────────────────────
// Messages for failures reported by Google itself, before our own code runs.
function _googleErrMsg(type) {
  const lang = document.documentElement.getAttribute('lang')
    || document.documentElement.lang || 'en';
  const M = {
    en: {
      popup_failed_to_open: 'Your browser blocked the Google window. Allow pop-ups for this site (on iPhone: Settings → Apps → Safari → turn off Block Pop-ups), then try again — or just register with your email below.',
      popup_closed: 'The Google window was closed before sign-in finished. Please try again.',
      unregistered_origin: 'Google sign-in is not enabled for this address yet. Please register with your email below.',
      opt_out_or_no_session: 'You are not signed in to Google in this browser. Sign in to Google first, or register with your email below.',
      suppressed_by_user: 'Google sign-in was dismissed. Please try again, or register with your email below.',
      unknown: 'Google sign-in could not be completed. Please register with your email below — it works the same way.'
    },
    ru: {
      popup_failed_to_open: 'Браузер заблокировал окно Google. Разрешите всплывающие окна для сайта (на iPhone: Настройки → Приложения → Safari → выключите «Блокировать всплывающие окна») и попробуйте снова — или зарегистрируйтесь по email ниже.',
      popup_closed: 'Окно Google закрылось до завершения входа. Попробуйте ещё раз.',
      unregistered_origin: 'Вход через Google для этого адреса пока не включён. Пожалуйста, зарегистрируйтесь по email ниже.',
      opt_out_or_no_session: 'В этом браузере вы не вошли в Google. Сначала войдите в аккаунт Google или зарегистрируйтесь по email ниже.',
      suppressed_by_user: 'Вход через Google был отклонён. Попробуйте снова или зарегистрируйтесь по email ниже.',
      unknown: 'Завершить вход через Google не удалось. Зарегистрируйтесь по email ниже — результат будет таким же.'
    },
    el: {
      popup_failed_to_open: 'Ο περιηγητής μπλόκαρε το παράθυρο της Google. Επιτρέψτε τα αναδυόμενα παράθυρα και δοκιμάστε ξανά — ή εγγραφείτε με email παρακάτω.',
      popup_closed: 'Το παράθυρο της Google έκλεισε πριν ολοκληρωθεί η σύνδεση. Δοκιμάστε ξανά.',
      unregistered_origin: 'Η σύνδεση με Google δεν είναι ενεργή για αυτή τη διεύθυνση. Εγγραφείτε με email παρακάτω.',
      opt_out_or_no_session: 'Δεν έχετε συνδεθεί στη Google σε αυτόν τον περιηγητή. Συνδεθείτε πρώτα ή εγγραφείτε με email.',
      suppressed_by_user: 'Η σύνδεση με Google ακυρώθηκε. Δοκιμάστε ξανά ή εγγραφείτε με email.',
      unknown: 'Η σύνδεση με Google δεν ολοκληρώθηκε. Εγγραφείτε με email παρακάτω.'
    }
  };
  const set = M[lang] || M.en;
  return set[type] || set.unknown;
}

function _googleMsg(kind, fallback) {
  const lang = document.documentElement.getAttribute('lang')
    || document.documentElement.lang || 'en';
  const M = {
    en: {
      exists:  'An account with this email already exists. Please sign in with your email and password, or message the studio and we will link Google to your account.',
      network: 'Could not reach the studio server. Please check your connection and try again.',
      failed:  'Google sign-in did not go through. Please try again, or sign in with your email and password.'
    },
    ru: {
      exists:  'Аккаунт с этим email уже зарегистрирован. Войдите по email и паролю или напишите нам — мы привяжем Google к вашему аккаунту.',
      network: 'Не удалось связаться с сервером студии. Проверьте интернет и попробуйте снова.',
      failed:  'Войти через Google не получилось. Попробуйте ещё раз или войдите по email и паролю.'
    },
    el: {
      exists:  'Ισχύει ήδη λογαριασμός με αυτό το email. Συνδεθείτε με email και κωδικό ή επικοινωνήστε μαζί μας.',
      network: 'Δεν ήταν δυνατή η σύνδεση με τον διακομιστή. Δοκιμάστε ξανά.',
      failed:  'Η σύνδεση με Google δεν ολοκληρώθηκε. Δοκιμάστε ξανά ή χρησιμοποιήστε email και κωδικό.'
    }
  };
  return (M[lang] || M.en)[kind] || fallback || (M.en[kind]);
}

// Show a sign-in error where the visitor is actually looking. The Google button
// can be triggered from the booking modal as well as from the auth modal, and
// writing into a hidden container is what made failures look like "nothing
// happens".
function _showGoogleError(msg) {
  const bookingEl = document.getElementById('bookingModal');
  const authEl    = document.getElementById('authModal');

  let target = null;
  if (bookingEl && !bookingEl.hidden) {
    target = document.getElementById('bmGoogleErr') || document.getElementById('bmIaLoginErr');
  }
  if (!target && authEl && !authEl.hidden) {
    target = document.getElementById('authModalError');
  }
  if (!target) {
    // Neither modal is on screen — open the auth modal so the message is seen.
    if (typeof AuthModal !== 'undefined') AuthModal.open('login');
    target = document.getElementById('authModalError');
  }
  if (!target) { alert(msg); return; }

  target.textContent = msg;
  target.classList.add('visible');
  target.style.display = 'block';
  try { target.scrollIntoView({ block: 'nearest', behavior: 'smooth' }); } catch (_) {}
}

// ── Header button update ─────────────────────────────────────────
function _updateHeaderBtn(name, loggedIn) {
  const label = document.getElementById('headerAccountLabel');
  const btn   = document.getElementById('headerAccountBtn');
  const mobBtn = document.getElementById('mobileSignInBtn');

  if (label) {
    if (loggedIn && name) {
      label.removeAttribute('data-i18n');
      label.textContent = name;
      if (btn) btn.href = 'account.html';
      if (typeof window._removeHeaderSignInListener === 'function') {
        window._removeHeaderSignInListener();
      }
    } else {
      label.setAttribute('data-i18n', 'nav_signin');
      label.textContent = (window.SVS_I18N ? SVS_I18N.t('nav_signin') : 'Sign In');
      if (btn) btn.href = '#';
    }
  }

  // Update mobile person icon — filled when logged in
  if (mobBtn) {
    if (loggedIn && name) {
      mobBtn.setAttribute('aria-label', name);
      mobBtn.title = name;
      // Filled person icon
      mobBtn.innerHTML = `<svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="8" r="4" fill="rgba(107,79,160,0.18)"/><path d="M4 20c0-4 3.6-7 8-7s8 3 8 7" stroke="var(--color-primary,#6B4FA0)"/></svg>`;
      mobBtn.onclick = (e) => { e.preventDefault(); window.location.href = '/account'; };
    } else {
      mobBtn.setAttribute('aria-label', 'Sign In');
      mobBtn.title = 'Sign In';
      mobBtn.innerHTML = `<svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="8" r="4"/><path d="M4 20c0-4 3.6-7 8-7s8 3 8 7"/></svg>`;
      mobBtn.onclick = (e) => { e.preventDefault(); if(typeof AuthModal!=='undefined') AuthModal.open('login'); else window.location.href='/account'; };
    }
  }
}

// ── Wire Sign In button in header ────────────────────────────────
document.addEventListener('DOMContentLoaded', () => {
  // Load Google GSI script, then initialise it ourselves and render the buttons.
  const gsiScript = document.createElement('script');
  gsiScript.src = 'https://accounts.google.com/gsi/client';
  gsiScript.async = true;
  gsiScript.onload = () => svsRenderGoogleButtons();
  document.head.appendChild(gsiScript);

  // The script may already be present (account.html loads it with its own tag).
  if (window.google && window.google.accounts && window.google.accounts.id) {
    svsRenderGoogleButtons();
  }
  // The redirect button does not need Google's script at all, so ask for it
  // straight away rather than waiting for a script that a phone may never load.
  svsRenderGoogleButtons();

  // Just came back from the Google redirect: pick the interrupted booking back up.
  let gSignal = null;
  try { gSignal = sessionStorage.getItem(SVS_G_SIGNAL_KEY); } catch (_) {}
  if (gSignal === 'profile') {
    try { sessionStorage.removeItem(SVS_G_SIGNAL_KEY); } catch (_) {}
    setTimeout(svsOpenGoogleProfile, 0);
  } else if (gSignal === '1') {
    try { sessionStorage.removeItem(SVS_G_SIGNAL_KEY); } catch (_) {}
    setTimeout(async () => {
      try {
        const p = parseJWT(getToken()) || {};
        _updateHeaderBtn(String(p.name || '').split(' ')[0], true);
      } catch (_) {}
      if (typeof BookingModal !== 'undefined' && BookingModal.resumePendingBooking) {
        try { await BookingModal.resumePendingBooking(); } catch (_) {}
      }
    }, 400);
  }

  const headerBtn = document.getElementById('headerAccountBtn');
  const token     = getToken();

  // Named handler so we can remove it after login
  function _headerSignInClick(e) {
    e.preventDefault();
    AuthModal.open('login');
  }
  window._removeHeaderSignInListener = () => {
    if (headerBtn) headerBtn.removeEventListener('click', _headerSignInClick);
  };

  if (isTokenValid(token)) {
    // Already logged in — show name, link goes to account.html
    const payload = parseJWT(token);
    if (payload?.name) {
      _updateHeaderBtn(payload.name.split(' ')[0], true);
    }
  } else {
    // Not logged in — clicking opens auth modal
    if (headerBtn) {
      headerBtn.addEventListener('click', _headerSignInClick);
    }
  }

  // Logout support (from account.html link)
  document.querySelectorAll('[data-action="logout"]').forEach(el => {
    el.addEventListener('click', e => {
      e.preventDefault();
      clearToken();
      _updateHeaderBtn('', false);
    });
  });
});

// Our own Google button keeps its label in the page language.
window.addEventListener('svs:langchange', () => {
  document.querySelectorAll('.svs-google-btn span').forEach(el => { el.textContent = svsGoogleButtonLabel(); });
});

/*
 * gift-checkout.js — online purchase of a Gift Certificate on /gift-certificates.
 *
 * Shown ONLY when GET /api/payments/config reports enabled:true.
 * No sign-in required: gift buyers are often purchasing for someone else.
 * Server validates the amount against [20, 40, 60, 120, 180, 240] and creates a Stripe Checkout Session.
 * On paid webhook, soul-vibe-api records the order in vibes-panel (/gift-certificates) and notifies admins.
 */
(function () {
  'use strict';

  var AMOUNTS = [20, 40, 60, 120, 180, 240];
  var api = function () {
    return window.SVS_API_BASE || (typeof API_BASE !== 'undefined' ? API_BASE
      : (location.hostname === 'localhost' || location.hostname === '127.0.0.1' ? 'http://localhost:3001' : 'https://soul-vibe-api.onrender.com'));
  };
  var t = function (k) { return window.SVS_I18N ? SVS_I18N.t(k) : k; };
  var lang = function () { return window.SVS_I18N ? SVS_I18N.getLang() : 'en'; };
  var validEmail = function (e) { return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(String(e || '').trim()); };

  var state = { amount: 60, format: 'digital', busy: false, enabled: false };

  function syncSelection() {
    document.querySelectorAll('.gc-amt-btn').forEach(function (b) {
      var on = Number(b.getAttribute('data-amount')) === state.amount;
      b.classList.toggle('is-selected', on);
      b.setAttribute('aria-pressed', on ? 'true' : 'false');
    });
    document.querySelectorAll('.gc-fmt-card').forEach(function (c) {
      var on = c.getAttribute('data-format') === state.format;
      c.classList.toggle('is-selected', on);
      c.setAttribute('aria-pressed', on ? 'true' : 'false');
    });
    var btn = document.getElementById('gcPayBtn');
    if (btn) {
      btn.textContent = state.busy
        ? t('gc_buy_wait')
        : t('gc_buy_btn').replace('{amount}', String(state.amount));
    }
    var msg = document.getElementById('gcBuyerMessage');
    if (msg) msg.setAttribute('placeholder', t('gc_buy_message_ph'));
    var termsText = document.getElementById('gcTermsText');
    if (termsText && window.SVS_I18N) termsText.innerHTML = SVS_I18N.t('consent_terms');
  }

  function setError(key) {
    var el = document.getElementById('gcBuyErr');
    if (!el) return;
    if (!key) { el.hidden = true; el.textContent = ''; return; }
    el.hidden = false;
    el.textContent = t(key);
  }

  function setBusy(on) {
    state.busy = !!on;
    var btn = document.getElementById('gcPayBtn');
    if (btn) {
      btn.disabled = state.busy;
      btn.setAttribute('aria-busy', state.busy ? 'true' : 'false');
    }
    syncSelection();
  }

  function goCheckout(url) {
    var moved = false;
    var go = function () { if (moved) return; moved = true; location.href = url; };
    try {
      if (typeof window.svsTrack === 'function') {
        var sent = window.svsTrack('begin_checkout', {
          currency: 'EUR',
          value: state.amount,
          items: [{
            item_id: 'GIFT_' + state.amount + '_' + state.format.toUpperCase(),
            item_name: 'Gift Certificate €' + state.amount + ' (' + state.format + ')',
            item_category: 'Gift Certificate',
            price: state.amount,
            quantity: 1,
          }],
          event_callback: go,
          event_timeout: 600,
        });
        if (sent === true) { setTimeout(go, 650); return; }
      }
    } catch (_) {}
    go();
  }

  async function submit(e) {
    e.preventDefault();
    if (state.busy) return;
    setError('');
    var name = (document.getElementById('gcBuyerName').value || '').trim();
    var email = (document.getElementById('gcBuyerEmail').value || '').trim();
    var phone = (document.getElementById('gcBuyerPhone').value || '').trim();
    var recipient = (document.getElementById('gcRecipientName').value || '').trim();
    var message = (document.getElementById('gcBuyerMessage').value || '').trim();
    var terms = document.getElementById('gcTermsCheck').checked;

    if (name.length < 2) { setError('gc_buy_err_name'); document.getElementById('gcBuyerName').focus(); return; }
    if (!validEmail(email)) { setError('gc_buy_err_email'); document.getElementById('gcBuyerEmail').focus(); return; }
    if (phone.replace(/\D/g, '').length < 6) { setError('gc_buy_err_phone'); document.getElementById('gcBuyerPhone').focus(); return; }
    if (!terms) { setError('gc_buy_err_terms'); document.getElementById('gcTermsCheck').focus(); return; }

    setBusy(true);
    try {
      var r = await fetch(api() + '/api/payments/gift-checkout', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          amount_eur: state.amount,
          format: state.format,
          buyer_name: name,
          buyer_email: email,
          buyer_phone: phone,
          recipient_name: recipient,
          message: message,
          lang: lang(),
        }),
      });
      var d = await r.json().catch(function () { return {}; });
      if (r.ok && d.url && /^https:\/\/checkout\.stripe\.com\//.test(d.url)) {
        goCheckout(d.url);
        return;
      }
      setBusy(false);
      if (d.code === 'buyer_name') return setError('gc_buy_err_name');
      if (d.code === 'buyer_email') return setError('gc_buy_err_email');
      if (d.code === 'buyer_phone') return setError('gc_buy_err_phone');
      setError('gc_buy_err_generic');
    } catch (_) {
      setBusy(false);
      setError('gc_buy_err_generic');
    }
  }

  function enableUI() {
    state.enabled = true;
    var box = document.getElementById('gcBuyBox');
    var heroBuy = document.getElementById('gcHeroBuy');
    if (box) box.hidden = false;
    if (heroBuy) heroBuy.hidden = false;
    document.body.classList.add('gc-online-on');

    // Pre-fill from logged-in JWT if present (convenience only).
    try {
      var tok = localStorage.getItem('svs_token');
      if (tok && tok.split('.').length === 3) {
        var payload = JSON.parse(decodeURIComponent(Array.prototype.map.call(atob(tok.split('.')[1].replace(/-/g, '+').replace(/_/g, '/')), function (c) {
          return '%' + ('00' + c.charCodeAt(0).toString(16)).slice(-2);
        }).join('')));
        var nEl = document.getElementById('gcBuyerName');
        var eEl = document.getElementById('gcBuyerEmail');
        if (nEl && !nEl.value && payload.name) nEl.value = payload.name;
        if (eEl && !eEl.value && payload.email) eEl.value = payload.email;
      }
    } catch (_) {}

    if (new URLSearchParams(location.search).get('cancelled') === '1') {
      var cEl = document.getElementById('gcCancelledNote');
      if (cEl) cEl.hidden = false;
    }

    document.querySelectorAll('.gc-amt-btn').forEach(function (b) {
      b.addEventListener('click', function () {
        var v = Number(b.getAttribute('data-amount'));
        if (AMOUNTS.indexOf(v) >= 0) { state.amount = v; syncSelection(); }
      });
    });
    document.querySelectorAll('.gc-fmt-card').forEach(function (c) {
      c.addEventListener('click', function () {
        var f = c.getAttribute('data-format');
        if (f === 'digital' || f === 'printed') { state.format = f; syncSelection(); }
      });
      c.addEventListener('keydown', function (e) {
        if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); c.click(); }
      });
    });

    var form = document.getElementById('gcBuyForm');
    if (form) {
      form.addEventListener('submit', submit);
      form.addEventListener('input', function () { setError(''); });
      form.addEventListener('change', function () { setError(''); });
    }
    syncSelection();
  }

  async function init() {
    try {
      var r = await fetch(api() + '/api/payments/config', { headers: { Accept: 'application/json' } });
      var d = await r.json().catch(function () { return {}; });
      if (r.ok && d && d.enabled) enableUI();
    } catch (_) {}
  }

  window.addEventListener('svs:langchange', function () { if (state.enabled) syncSelection(); });
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init);
  else init();
})();

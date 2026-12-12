/**
 * Soul Vibe Space — Custom Booking Modal
 * Full booking flow: service → date/slot → confirm
 * No Simplybook widget dependency
 */

var API_BASE = window.SVS_API_BASE
  || (location.hostname === 'localhost' || location.hostname === '127.0.0.1'
      ? 'http://localhost:3001'
      : 'https://soul-vibe-api.onrender.com');

// ── BookingModal ───────────────────────────────────────────────────
const BookingModal = (() => {
  // How many months of availability to request in one go. SimplyBook classes
  // often run out of slots late in the current month, so a single-month window
  // made the calendar look completely empty. Always look ahead.
  const HORIZON_MONTHS = 3;
  // SimplyBook rejects long ranges outright ("Period too long", ~31 days max), so the
  // horizon is fetched in chunks. 28 days = the API's cache window (soul-vibe-api
  // sb-windows.js): 3 months are 4 requests instead of 5, at most 2 at a time —
  // SimplyBook allows 5000 API requests a day and 2 in parallel (11.12: limit hit).
  const CHUNK_DAYS = 28;
  const SLOT_CHUNKS_PARALLEL = 2;

  const MONTH_NAMES = {
    en: ['January','February','March','April','May','June','July','August','September','October','November','December'],
    ru: ['Январь','Февраль','Март','Апрель','Май','Июнь','Июль','Август','Сентябрь','Октябрь','Ноябрь','Декабрь'],
    el: ['Ιανουάριος','Φεβρουάριος','Μάρτιος','Απρίλιος','Μάιος','Ιούνιος','Ιούλιος','Αύγουστος','Σεπτέμβριος','Οκτώβριος','Νοέμβριος','Δεκέμβριος']
  };
  const MONTH_NAMES_IN = {
    en: ['January','February','March','April','May','June','July','August','September','October','November','December'],
    ru: ['январе','феврале','марте','апреле','мае','июне','июле','августе','сентябре','октябре','ноябре','декабре'],
    el: ['Ιανουάριο','Φεβρουάριο','Μάρτιο','Απρίλιο','Μάιο','Ιούνιο','Ιούλιο','Αύγουστο','Σεπτέμβριο','Οκτώβριο','Νοέμβριο','Δεκέμβριο']
  };
  const DAY_NAMES = {
    en: ['Mo','Tu','We','Th','Fr','Sa','Su'],
    ru: ['Пн','Вт','Ср','Чт','Пт','Сб','Вс'],
    el: ['Δε','Τρ','Τε','Πε','Πα','Σα','Κυ']
  };

  // UI strings for the booking window (EN/RU/EL). Every visible label that is
  // not a class name/description coming from SimplyBook lives here, so a
  // visitor reading the site in Russian or Greek never sees English fallbacks.
  const STR = {
    choose_class:  { en: 'Choose a class', ru: 'Выберите занятие', el: 'Επιλέξτε μάθημα' },
    load_failed:   { en: 'Failed to load classes. Please try again.', ru: 'Не удалось загрузить занятия. Попробуйте ещё раз.', el: 'Αποτυχία φόρτωσης μαθημάτων. Δοκιμάστε ξανά.' },
    retry:         { en: 'Try again', ru: 'Попробовать снова', el: 'Δοκιμάστε ξανά' },
    min:           { en: 'min', ru: 'мин', el: 'λεπτά' },
    duration:      { en: 'Duration', ru: 'Длительность', el: 'Διάρκεια' },
    price:         { en: 'Price', ru: 'Стоимость', el: 'Τιμή' },
    instructor:    { en: 'Instructor', ru: 'Преподаватель', el: 'Εκπαιδευτής' },
    read_more:     { en: 'Read more ↓', ru: 'Читать далее ↓', el: 'Διαβάστε περισσότερα ↓' },
    show_less:     { en: 'Show less ↑', ru: 'Свернуть ↑', el: 'Λιγότερα ↑' },
    confirm:       { en: 'Confirm booking', ru: 'Подтвердить запись', el: 'Επιβεβαίωση κράτησης' },
    enter_email_pw:{ en: 'Please enter email and password', ru: 'Введите email и пароль', el: 'Συμπληρώστε email και κωδικό' },
    login_failed:  { en: 'Sign-in failed. Please check your email and password.', ru: 'Не удалось войти. Проверьте email и пароль.', el: 'Η σύνδεση απέτυχε. Ελέγξτε το email και τον κωδικό.' },
    fill_all:      { en: 'Please fill in all fields', ru: 'Заполните все поля', el: 'Συμπληρώστε όλα τα πεδία' },
    terms_required:{ en: 'Please agree to the Terms & Conditions and Privacy Policy to continue.', ru: 'Чтобы продолжить, примите Условия и Политику конфиденциальности.', el: 'Για να συνεχίσετε, αποδεχτείτε τους Όρους και την Πολιτική Απορρήτου.' },
    reg_btn:       { en: 'Create Account', ru: 'Создать аккаунт', el: 'Δημιουργία' },
    login_btn:     { en: 'Sign In', ru: 'Войти', el: 'Σύνδεση' },
    booking_failed:{ en: '⚠️ Booking failed. Please try again or contact us.', ru: '⚠️ Не удалось записаться. Попробуйте ещё раз или напишите нам.', el: '⚠️ Αδύνατη η κράτηση. Δοκιμάστε ξανά ή επικοινωνήστε μαζί μας.' },
    user:          { en: 'User', ru: 'Профиль', el: 'Χρήστης' },
    close:         { en: 'Close', ru: 'Закрыть', el: 'Κλείσιμο' },
    pick_date_hint:{ en: 'Pick a date on the calendar', ru: 'Выберите дату в календаре', el: 'Επιλέξτε ημέρα στο ημερολόγιο' },
    prev_month:    { en: 'Previous month', ru: 'Предыдущий месяц', el: 'Προηγούμενος μήνας' },
    next_month:    { en: 'Next month', ru: 'Следующий месяц', el: 'Επόμενος μήνας' },
  };
  function _s(key) { return _t(STR[key] || { en: key }); }

  // Class name in the visitor's language when a translation exists (i18n.js
  // keeps the RU/EL names keyed by SimplyBook id), otherwise the CRM name.
  // The class language and teacher are kept: «Инь йога (рус.) · Елена» (svsClassName in i18n.js).
  function _svcName(s) {
    if (!s) return '';
    if (typeof svsClassName === 'function') return svsClassName(s.id, s.name, _lang());
    return (typeof getSvcName === 'function') ? getSvcName(s.id, s.name) : s.name;
  }
  // Shared dictionary string (i18n.js) with a fallback.
  function _k(key, fb) {
    const v = window.SVS_I18N ? SVS_I18N.t(key) : '';
    return (v && v !== key) ? v : (fb || key);
  }
  const STUDIO_ADDRESS = '50 Agias Zonis, Limassol 3090';
  const STUDIO_MAP_URL = 'https://g.co/kgs/G6ZR1W7';

  // State
  let _step = null;     // which screen is on display — used to re-render on language change
  let _services = null;
  let _selectedService = null;
  let _servicesApiOrder = null; // поле order из /api/booking/services (null = старый API)
  let _svcFilter = '';          // активная пилюля в «Выберите занятие»
  let _selectedDate = null;
  let _selectedSlot = null;
  let _slots = {};
  let _currentMonth = new Date();
  let _loading = false;
  // Availability-loading state
  let _slotsError = false;
  let _slotsBusy = false;   // the API answered «SimplyBook request limit» (503 sb_rate_limited / 429)
  let _slotsLoading = false;
  let _loadedFrom = null;   // ISO date string of the currently cached window
  let _loadedTo = null;
  // Step 2 view: 'list' = only dates that have slots (default), 'calendar' = month grid.
  let _viewMode = 'list';
  let _listShown = 0;       // how many dates the list currently shows
  const LIST_DAYS = 60;     // list horizon, days ahead
  const LIST_PAGE = 8;      // dates per "Show more dates"

  // DOM refs
  let _modal, _backdrop;
  let _directService = false;

  function _el(id) { return document.getElementById(id); }

  function _lang() {
    const l = (document.documentElement.lang || 'en').slice(0, 2);
    return (l === 'ru' || l === 'el') ? l : 'en';
  }

  // Язык писем о записи (#213): у бэкенда только RU и EN, греческий → EN.
  function _bookLang() {
    return _lang() === 'ru' ? 'ru' : 'en';
  }

  function _t(dict) {
    const l = _lang();
    return dict[l] || dict.en;
  }

  function _fmtISO(d) {
    return `${d.getFullYear()}-${String(d.getMonth()+1).padStart(2,'0')}-${String(d.getDate()).padStart(2,'0')}`;
  }

  function _todayMidnight() {
    const t = new Date(); t.setHours(0,0,0,0); return t;
  }

  function _resetSlotState() {
    _slots = {};
    _slotsError = false;
    _slotsBusy = false;
    _slotsLoading = false;
    _loadedFrom = null;
    _loadedTo = null;
  }

  // All future dates (today onwards) that actually have slots, sorted ascending
  function _futureSlotDates() {
    const today = _todayMidnight();
    return Object.keys(_slots)
      .filter(k => _slots[k] && _slots[k].length > 0 && new Date(k + 'T00:00:00') >= today)
      .sort();
  }

  function _monthPrefix(date) {
    return `${date.getFullYear()}-${String(date.getMonth()+1).padStart(2,'0')}`;
  }

  // Split [start, end] into consecutive chunks of at most CHUNK_DAYS days.
  function _splitRange(start, end) {
    const chunks = [];
    let cur = new Date(start);
    while (cur <= end) {
      const chunkEnd = new Date(cur);
      chunkEnd.setDate(chunkEnd.getDate() + CHUNK_DAYS - 1);
      if (chunkEnd > end) chunkEnd.setTime(end.getTime());
      chunks.push([_fmtISO(cur), _fmtISO(chunkEnd)]);
      cur = new Date(chunkEnd);
      cur.setDate(cur.getDate() + 1);
    }
    return chunks;
  }

  // GA4 (analytics.js): no-op without consent. Never breaks booking.
  function _track(name, params) {
    try {
      if (typeof window.svsTrack !== 'function') return;
      const p = { page_path: location.pathname };
      Object.keys(params || {}).forEach(k => { if (params[k] !== undefined && params[k] !== null && params[k] !== '') p[k] = params[k]; });
      window.svsTrack(name, p);
    } catch (_) {}
  }

  // ── Open / Close ──────────────────────────────────────────────
  async function open(serviceId = null, date = null, time = null) {
    _modal = _el('bookingModal');
    if (!_modal) return;

    // Reset state
    _selectedService = serviceId;
    _directService = !!(serviceId && (!date || !time));
    _selectedDate = date || null;
    _selectedSlot = time || null;
    _currentMonth = date ? new Date(date + 'T00:00:00') : new Date();
    _resetSlotState();

    _modal.hidden = false;
    document.body.style.overflow = 'hidden';
    _track('booking_start', { service_id: serviceId ? String(serviceId) : undefined, class_date: date || undefined });

    // Set up backdrop
    _backdrop = _el('bookingModalBackdrop');
    if (_backdrop) _backdrop.onclick = close;

    // Close button
    const closeBtn = _el('bookingModalClose');
    if (closeBtn) closeBtn.onclick = close;
    _applyChromeLabels();

    // ESC key
    document.addEventListener('keydown', _onEsc);

    // If all params provided — jump straight to confirm (or auth gate if not logged in)
    if (serviceId && date && time) {
      // Ensure services are loaded for name lookup
      if (!_services) {
        try {
          const token = _getToken();
          const res = await fetch(`${API_BASE}/api/booking/services`, {
            headers: token ? { 'Authorization': `Bearer ${token}` } : {}
          });
          const data = await res.json();
          _services = data.services || [];
          _servicesApiOrder = data.order || null;
        } catch(e) { _services = []; }
      }
      _selectedService = serviceId;

      // If not logged in — show auth gate immediately, no silent confirm step
      if (!_getToken()) {
        try {
          localStorage.setItem('svs_pending_booking', JSON.stringify({
            service_id: serviceId, date, time
          }));
        } catch(_) {}
        await _renderAuthGate();
        return;
      }

      await _renderStep('confirm');
      return;
    }

    // Direct class click (e.g. from /classes or homepage carousel): skip the full 30-class list
    if (serviceId) {
      if (!_services) {
        const body = _el('bookingModalBody');
        if (body) body.innerHTML = `<div class="bm-loading"><div class="bm-spinner"></div></div>`;
        try {
          const token = _getToken();
          const res = await fetch(`${API_BASE}/api/booking/services`, {
            headers: token ? { 'Authorization': `Bearer ${token}` } : {}
          });
          const data = await res.json();
          _services = data.services || [];
          _servicesApiOrder = data.order || null;
        } catch(e) { _services = []; }
      }
      await _selectService(serviceId);
      return;
    }

    // Load and render all classes
    await _renderStep('services');
  }

  // Accessible names of the static modal markup, in the page language.
  function _applyChromeLabels() {
    if (_modal) _modal.setAttribute('aria-label', _t({ en: 'Book a class', ru: 'Запись на занятие', el: 'Κράτηση μαθήματος' }));
    const closeBtn = _el('bookingModalClose');
    if (closeBtn) closeBtn.setAttribute('aria-label', _s('close'));
  }

  function _bindModalChrome() {
    _modal = _el('bookingModal');
    _backdrop = _el('bookingModalBackdrop');
    if (_backdrop) _backdrop.onclick = close;
    const closeBtn = _el('bookingModalClose');
    if (closeBtn) closeBtn.onclick = close;
    _applyChromeLabels();
    document.removeEventListener('keydown', _onEsc);
    document.addEventListener('keydown', _onEsc);
  }

  function close() {
    const m = _modal || _el('bookingModal');
    if (m) m.hidden = true;
    document.body.style.overflow = '';
    document.removeEventListener('keydown', _onEsc);
  }

  function _onEsc(e) {
    if (e.key === 'Escape') close();
  }

  // ── Step renderer ─────────────────────────────────────────────
  async function _renderStep(step) {
    const body = _el('bookingModalBody');
    if (!body) return;
    _step = step;

    if (step === 'services') {
      await _renderServices(body);
    } else if (step === 'schedule') {
      _renderSchedule(body);
    } else if (step === 'confirm') {
      _renderConfirm(body);
      _loadPay();
    } else if (step === 'success') {
      _renderSuccess(body);
      _paintPay('bmSuccessPay', _lastPlan, 'success');
    }
  }

  // Wording for the wake-up wait, in the language the page is showing.
  function _loadingText(which) {
    const lang = (document.documentElement.lang || 'en').slice(0, 2);
    const copy = {
      en: { primary: 'Loading available classes\u2026', slow: 'First load of the day takes a little longer \u2014 please stay on this screen.' },
      ru: { primary: '\u0417\u0430\u0433\u0440\u0443\u0436\u0430\u0435\u043c \u0434\u043e\u0441\u0442\u0443\u043f\u043d\u044b\u0435 \u043a\u043b\u0430\u0441\u0441\u044b\u2026', slow: '\u041f\u0435\u0440\u0432\u0430\u044f \u0437\u0430\u0433\u0440\u0443\u0437\u043a\u0430 \u0437\u0430 \u0434\u0435\u043d\u044c \u0438\u0434\u0451\u0442 \u0447\u0443\u0442\u044c \u0434\u043e\u043b\u044c\u0448\u0435 \u2014 \u043f\u043e\u0436\u0430\u043b\u0443\u0439\u0441\u0442\u0430, \u043d\u0435 \u0437\u0430\u043a\u0440\u044b\u0432\u0430\u0439\u0442\u0435 \u044d\u0442\u043e \u043e\u043a\u043d\u043e.' },
      el: { primary: '\u03a6\u03bf\u03c1\u03c4\u03ce\u03bd\u03bf\u03bd\u03c4\u03b1\u03b9 \u03c4\u03b1 \u03b4\u03b9\u03b1\u03b8\u03ad\u03c3\u03b9\u03bc\u03b1 \u03bc\u03b1\u03b8\u03ae\u03bc\u03b1\u03c4\u03b1\u2026', slow: '\u0397 \u03c0\u03c1\u03ce\u03c4\u03b7 \u03c6\u03cc\u03c1\u03c4\u03c9\u03c3\u03b7 \u03c4\u03b7\u03c2 \u03b7\u03bc\u03ad\u03c1\u03b1\u03c2 \u03b1\u03c1\u03b3\u03b5\u03af \u03bb\u03af\u03b3\u03bf \u2014 \u03bc\u03b7\u03bd \u03ba\u03bb\u03b5\u03af\u03c3\u03b5\u03c4\u03b5 \u03b1\u03c5\u03c4\u03cc \u03c4\u03bf \u03c0\u03b1\u03c1\u03ac\u03b8\u03c5\u03c1\u03bf.' }
    };
    return (copy[lang] || copy.en)[which];
  }

  // ── Services list ─────────────────────────────────────────────
  async function _renderServices(body) {
    // The booking service sleeps when nobody has used it for a while and takes
    // up to ~40 seconds to wake up. A bare spinner for that long reads as broken,
    // so say what is happening, and after 6 seconds admit that it is slow.
    body.innerHTML = `<div class="bm-loading">`
      + `<div class="bm-spinner"></div>`
      + `<p class="bm-loading-text">${_loadingText('primary')}</p>`
      + `<p class="bm-loading-hint" id="bmLoadingHint" hidden>${_loadingText('slow')}</p>`
      + `</div>`;
    const hintTimer = setTimeout(() => {
      const h = document.getElementById('bmLoadingHint');
      if (h) h.hidden = false;
    }, 6000);

    if (!_services) {
      try {
        const token = _getToken();
        const res = await fetch(`${API_BASE}/api/booking/services`, {
          headers: token ? { 'Authorization': `Bearer ${token}` } : {}
        });
        const data = await res.json();
        const rawServices = data.services || [];
        _servicesApiOrder = data.order || null;
        // Filter by Simplybook CRM visibility (eye toggle = category visibility)
        _services = (typeof SvsFilter !== 'undefined')
          ? await SvsFilter.filterVisibleServices(rawServices)
          : rawServices;
      } catch {
        clearTimeout(hintTimer);
        body.innerHTML = `<div class="bm-error">${_s('load_failed')}</div>`;
        return;
      }
    }
    clearTimeout(hintTimer);

    const lang = _lang();
    // Порядок = порядок услуг SimplyBook (как на /classes). Группа — только пилюли.
    const G = window.SvsGroups;
    const groupOf = s => (G ? G.groupOf(s) : 'other');
    const ordered = (G ? G.orderServices(_services, _servicesApiOrder) : _services.slice())
      .filter(s => groupOf(s) !== 'coworking');
    const present = new Set(ordered.map(groupOf));
    const pillKeys = G ? G.order.filter(k => present.has(k)) : [];
    if (_svcFilter && !present.has(_svcFilter)) _svcFilter = '';
    const allLabel = lang === 'ru' ? 'Все' : lang === 'el' ? 'Όλα' : 'All';

    const SB_CDN = 'https://simplybook.me';
    function _svcImg(s) {
      const p = s.picture_path || s.picture || '';
      if (!p) return '';
      return p.startsWith('http') ? p : `${SB_CDN}${p}`;
    }

    let html = `<div class="bm-services-header">
      <h2 class="bm-title">${_s('choose_class')}</h2>
    </div>`;
    if (pillKeys.length > 1) {
      const ydIdx = pillKeys.indexOf('yogaday');
      if (ydIdx > 0) {
        pillKeys.splice(ydIdx, 1);
        pillKeys.unshift('yogaday');
      }
      const freeText = lang === 'ru' ? 'Бесплатно' : 'Free';
      html += `<div class="bm-filters" role="group">`
        + `<button type="button" class="bm-filter${_svcFilter ? '' : ' active'}" aria-pressed="${!_svcFilter}" onclick="BookingModal._filterServices('')">${allLabel}</button>`
        + pillKeys.map(k => {
            const isYd = k === 'yogaday';
            const cls = `bm-filter${isYd ? ' bm-filter--yogaday' : ''}${_svcFilter === k ? ' active' : ''}`;
            const inner = isYd
              ? `<span class="bm-filter-dot" aria-hidden="true"></span><span>${_esc(G.label(k, lang))}</span><span class="bm-filter-tag">${freeText}</span>`
              : _esc(G.label(k, lang));
            return `<button type="button" class="${cls}" aria-pressed="${_svcFilter === k}" onclick="BookingModal._filterServices('${k}')">${inner}</button>`;
          }).join('')
        + `</div>`;
    }
    {
      html += `<div class="bm-category">
        <div class="bm-services-grid">`;
      for (const s of ordered) {
        const g = groupOf(s);
        if (_svcFilter ? g !== _svcFilter : g === 'yogaday') continue;
        const duration = s.duration ? `${s.duration} ${_s('min')}` : '';
        const isFreeYd = g === 'yogaday' && !(s.price > 0);
        const price    = isFreeYd
          ? (lang === 'ru' ? 'Бесплатно' : 'Free')
          : (s.price > 0 ? `€${s.price.toFixed(0)}` : _esc(_k('sched_price_dropin', '€' + ((window.SVS_PRICES && SVS_PRICES.dropin_eur) || 20))));
        const imgUrl   = _svcImg(s);
        // Strip HTML + decode entities for clean display
        const rawDesc  = s.description
          ? s.description.replace(/<[^>]*>/g,'').replace(/&amp;/g,'&').replace(/&lt;/g,'<').replace(/&gt;/g,'>').replace(/&nbsp;/g,' ').trim()
          : '';
        const desc = rawDesc;
        const instructor = (s.instructor_name && (typeof svsIsPersonName !== 'function' || svsIsPersonName(s.instructor_name))) ? `<span class="bm-instructor-tag" title="${_esc(_s('instructor'))}">👤 ${_esc(s.instructor_name)}</span>` : '';
        const name = _svcName(s);
        html += `<div class="bm-service-card" data-id="${s.id}" onclick="BookingModal._pickService('${s.id}')">
          ${imgUrl ? `<div class="bm-service-img-wrap"><img class="bm-service-img" src="${_esc(_sbImg(imgUrl, 600))}" data-svs-orig="${_esc(imgUrl)}" alt="${_esc(name)}" loading="lazy" decoding="async" onerror="if(window.svsImgFallback&&svsImgFallback(this))return;this.parentElement.style.display='none'"></div>` : ''}
          <div class="bm-service-info">
            <div class="bm-service-name">${_esc(name)}</div>
            ${desc ? (() => {
              const BM_LIMIT = 180;
              const lMore = _s('read_more');
              const bmShort = desc.length > BM_LIMIT ? desc.slice(0, BM_LIMIT).trimEnd() + '…' : desc;
              const bmId = 'bmd-' + s.id;
              return desc.length > BM_LIMIT
                ? `<div class="bm-service-desc-wrap">
                    <div class="bm-service-desc" id="${bmId}" data-full="${_esc(desc)}" data-short="${_esc(bmShort)}">${_esc(bmShort)}</div>
                    <button type="button" class="bm-read-more-btn" aria-expanded="false" aria-controls="${bmId}" onclick="BookingModal._toggleDesc(event, this, '${bmId}')">${lMore}</button>
                  </div>`
                : `<div class="bm-service-desc">${_esc(desc)}</div>`;
            })() : ''}
            <div class="bm-service-meta">
              ${duration ? `<span class="bm-badge">${duration}</span>` : ''}
              <span class="bm-badge bm-badge-price">${price}</span>
              ${instructor}
            </div>
          </div>
        </div>`;
      }
      html += `</div></div>`;
    }

    body.innerHTML = html;
  }

  // «Read more» only expands/collapses the description. It sits inside the
  // clickable class card, so the click must not bubble up and select the class.
  function _toggleDesc(ev, btn, descId) {
    if (ev) { ev.preventDefault(); ev.stopPropagation(); }
    const d = document.getElementById(descId);
    if (!d) return;
    const expanded = d.dataset.expanded === '1';
    d.textContent = expanded ? d.dataset.short : d.dataset.full;
    d.dataset.expanded = expanded ? '0' : '1';
    btn.textContent = expanded ? _s('read_more') : _s('show_less');
    btn.setAttribute('aria-expanded', expanded ? 'false' : 'true');
  }

  async function _pickService(serviceId) {
    _selectedService = serviceId;
    await _selectService(serviceId);
  }

  async function _selectService(serviceId) {
    const body = _el('bookingModalBody');
    if (!body) return;
    _selectedService = serviceId;
    _selectedDate = null;
    _selectedSlot = null;
    _currentMonth = new Date();
    _resetSlotState();
    _viewMode = 'list';
    _listShown = 0;
    _renderStep('schedule');
  }

  // ── Schedule (calendar + slots) ───────────────────────────────
  // Step-2 labels (RU / EN / EL).
  const SCH = {
    choose:     { ru: 'Выберите дату и время', en: 'Choose a date and time', el: 'Επίλεξε ημέρα και ώρα' },
    to_cal:     { ru: 'Календарь', en: 'Calendar', el: 'Ημερολόγιο' },
    to_list:    { ru: 'Список дат', en: 'Available dates', el: 'Διαθέσιμες ημερομηνίες' },
    more:       { ru: 'Показать ещё даты', en: 'Show more dates', el: 'Περισσότερες ημερομηνίες' },
    list_hint:  { ru: 'Нажмите на время — и сразу к подтверждению.', en: 'Tap a time to go straight to confirmation.', el: 'Πάτησε μια ώρα για να συνεχίσεις στην επιβεβαίωση.' },
    empty:      { ru: 'В ближайшие 60 дней занятий этого класса нет. Напишите нам — подскажем ближайшую дату, или посмотрите общее расписание.',
                  en: 'There are no sessions of this class in the next 60 days. Message us and we’ll tell you the next date, or check the full schedule.',
                  el: 'Δεν υπάρχουν μαθήματα αυτής της τάξης τις επόμενες 60 ημέρες. Στείλε μας μήνυμα για την επόμενη ημερομηνία ή δες το πλήρες πρόγραμμα.' },
    wa:         { ru: 'Написать в WhatsApp', en: 'Message us on WhatsApp', el: 'Μήνυμα στο WhatsApp' },
    schedule:   { ru: 'Открыть расписание', en: 'Open the schedule', el: 'Άνοιγμα προγράμματος' },
    time_aria:  { ru: 'Записаться: {d}, {t}', en: 'Book: {d}, {t}', el: 'Κράτηση: {d}, {t}' },
  };
  const RU_MON_SHORT = ['янв', 'фев', 'мар', 'апр', 'мая', 'июн', 'июл', 'авг', 'сен', 'окт', 'ноя', 'дек'];

  function _renderSchedule(body) {
    const service = _services?.find(s => String(s.id) === String(_selectedService));
    const serviceName = service ? _esc(_svcName(service)) : '';
    const lang = _lang();

    const backLabel = lang === 'ru' ? '← Все занятия' : lang === 'el' ? '← Όλα τα μαθήματα' : '← All classes';
    const chooseLabel = lang === 'ru' ? 'Выберите дату' : lang === 'el' ? 'Επιλέξτε ημέρα' : 'Choose a date';
    const slotsLabel = lang === 'ru' ? 'Доступное время' : lang === 'el' ? 'Διαθέσιμες ώρες' : 'Available times';
    const isList = _viewMode !== 'calendar';
    const toggle = `<button type="button" class="bm-view-toggle" id="bmViewToggle" onclick="BookingModal._toggleView()"
        aria-pressed="${isList ? 'false' : 'true'}">${_esc(_t(isList ? SCH.to_cal : SCH.to_list))}</button>`;

    const isYd = !!(service && (window.SVSServicesFilter?.groupOf?.(service) === 'yogaday' || /yoga\s*day|13\.12/i.test(service.name || '')));
    const metaParts = [];
    if (service?.duration) metaParts.push(`${service.duration} ${_s('min')}`);
    if (isYd) {
      metaParts.push(_t({ en: 'Free · Yoga Day', ru: 'Бесплатно · Yoga Day', el: 'Δωρεάν · Yoga Day' }));
    } else if (service?.price > 0) {
      metaParts.push(`€${Number(service.price).toFixed(0)}`);
    } else if (service) {
      metaParts.push(_t({ en: 'Class Pass or drop-in', ru: 'По абонементу или разово', el: 'Με κάρτα ή μεμονωμένο' }));
    }
    const thumbHtml = service?.picture
      ? `<img class="bm-class-thumb" src="${_esc(_sbImg(service.picture, 168, 168))}" data-svs-orig="${_esc(service.picture)}" alt="" loading="lazy" decoding="async" onerror="if(window.svsImgFallback&&svsImgFallback(this))return;this.style.display='none'">`
      : '';
    const backRow = _directService
      ? ''
      : `<div class="bm-schedule-nav"><button type="button" class="bm-back-btn" onclick="BookingModal._goBack()">${backLabel}</button></div>`;

    const head = `
      ${backRow}
      <div class="bm-class-summary${isYd ? ' bm-class-summary--yd' : ''}">
        ${thumbHtml}
        <div class="bm-class-summary-text">
          <div class="bm-selected-service">${serviceName}</div>
          ${metaParts.length ? `<div class="bm-class-summary-meta">${_esc(metaParts.join(' · '))}</div>` : ''}
        </div>
      </div>`;

    if (isList) {
      body.innerHTML = head + `
      <div class="bm-dates-head">
        <div class="bm-calendar-title">${_esc(_t(SCH.choose))}</div>
        ${toggle}
      </div>
      <div id="bmDateList" class="bm-date-list" aria-live="polite"></div>`;
      _renderDateList();
      _loadSlotsForMonth(false);
      return;
    }

    body.innerHTML = head + `
      <div class="bm-dates-head">
        <div class="bm-calendar-title">${chooseLabel}</div>
        ${toggle}
      </div>
      <div class="bm-schedule-body">
        <div class="bm-calendar-section">
          <div id="bmCalendar" class="bm-calendar"></div>
        </div>
        <div class="bm-slots-section">
          <div class="bm-slots-title">${slotsLabel}</div>
          <div id="bmSlots" class="bm-slots"><div class="bm-slots-placeholder">${_s('pick_date_hint')}</div></div>
        </div>
      </div>`;

    _renderCalendar();
    // Allow auto-advance here: if the current month has no availability we jump
    // straight to the first month that does, instead of showing an all-grey grid.
    _loadSlotsForMonth(true);
  }

  // «Сб, 28 ноя» / «Sat 28 Nov» / «Σάβ 28 Νοε»
  function _listDateLabel(dateStr) {
    const d = new Date(dateStr + 'T00:00:00');
    const lang = _lang();
    if (lang === 'ru') {
      const wd = d.toLocaleDateString('ru-RU', { weekday: 'short' }).replace('.', '');
      return wd.charAt(0).toUpperCase() + wd.slice(1) + ', ' + d.getDate() + ' ' + RU_MON_SHORT[d.getMonth()];
    }
    const loc = lang === 'el' ? 'el-GR' : 'en-GB';
    const wd = d.toLocaleDateString(loc, { weekday: 'short' });
    const mo = d.toLocaleDateString(loc, { month: 'short' }).replace('.', '');
    return wd + ' ' + d.getDate() + ' ' + mo;
  }

  // Dates with slots from today to today + LIST_DAYS; today's past times are dropped.
  function _listDates() {
    const today = _todayMidnight();
    const last = new Date(today); last.setDate(last.getDate() + LIST_DAYS);
    const lastISO = _fmtISO(last), todayISO = _fmtISO(today);
    const now = new Date();
    const nowHM = String(now.getHours()).padStart(2, '0') + ':' + String(now.getMinutes()).padStart(2, '0');
    return _futureSlotDates()
      .filter(k => k <= lastISO)
      .map(k => ({ date: k, times: _slots[k].slice().sort().filter(t => k !== todayISO || t.slice(0, 5) > nowHM) }))
      .filter(x => x.times.length);
  }

  function _renderDateList() {
    const el = _el('bmDateList');
    if (!el) return;
    if (_slotsLoading || (!_loadedTo && !_slotsError)) {
      el.innerHTML = `<div class="bm-loading-small"><div class="bm-spinner bm-spinner-sm"></div>`
        + `<div class="bm-slots-placeholder">${_t({ ru: 'Загружаем расписание…', el: 'Φόρτωση διαθεσιμότητας…', en: 'Loading availability…' })}</div></div>`;
      return;
    }
    if (_slotsError) {
      el.innerHTML = `<div class="bm-slots-error">${_slotsBusy ? _t({ ru: 'Запись сейчас перегружена. Попробуйте через несколько минут или напишите нам — запишем вручную.', en: 'Booking is very busy right now. Please try again in a few minutes, or message us and we\u2019ll book you in.' }) : _t({ ru: 'Не удалось загрузить расписание', el: 'Αποτυχία φόρτωσης διαθεσιμότητας', en: "Couldn't load availability" })}</div>`
        + `<button class="bm-continue-btn" onclick="BookingModal._retryLoadSlots()">${_t({ ru: 'Попробовать снова', el: 'Δοκιμάστε ξανά', en: 'Try again' })}</button>`;
      return;
    }
    const dates = _listDates();
    const tgl = _el('bmViewToggle');
    if (tgl) tgl.hidden = !dates.length;
    if (!dates.length) {
      el.innerHTML = `<div class="bm-slots-empty">${_esc(_t(SCH.empty))}</div>
        <div class="bm-date-empty-actions">
          <a class="bm-wa-btn" href="https://wa.me/35795642888" target="_blank" rel="noopener">${_esc(_t(SCH.wa))}</a>
          <a class="bm-link-btn" href="/schedule">${_esc(_t(SCH.schedule))}</a>
        </div>`;
      return;
    }
    if (!_listShown) _listShown = LIST_PAGE;
    const shown = dates.slice(0, _listShown);
    const todayISO = _fmtISO(_todayMidnight());
    const tom = _todayMidnight(); tom.setDate(tom.getDate() + 1);
    const tomISO = _fmtISO(tom);
    let html = `<p class="bm-date-hint">${_esc(_t(SCH.list_hint))}</p><ul class="bm-date-rows">`;
    for (const x of shown) {
      const label = _listDateLabel(x.date);
      const dayTag = x.date === todayISO
        ? `<span class="bm-day-tag">${_esc(_t({ en: 'Today', ru: 'Сегодня', el: 'Σήμερα' }))}</span>`
        : x.date === tomISO
        ? `<span class="bm-day-tag">${_esc(_t({ en: 'Tomorrow', ru: 'Завтра', el: 'Αύριο' }))}</span>`
        : '';
      html += `<li class="bm-date-row${_selectedDate === x.date ? ' bm-date-row--sel' : ''}">
          <span class="bm-date-label"><span>${_esc(label)}</span>${dayTag}</span>
          <span class="bm-date-times">`
        + x.times.map(t => {
            const sel = _selectedDate === x.date && _selectedSlot === t;
            const aria = _t(SCH.time_aria).replace('{d}', label).replace('{t}', t.slice(0, 5));
            return `<button type="button" class="bm-slot bm-time-pill${sel ? ' bm-slot-selected' : ''}" aria-label="${_esc(aria)}"
              onclick="BookingModal._pickListSlot('${x.date}','${t}')"><span>${t.slice(0, 5)}</span><span class="bm-time-arrow" aria-hidden="true">→</span></button>`;
          }).join('')
        + `</span></li>`;
    }
    html += `</ul>`;
    if (dates.length > shown.length) {
      html += `<button type="button" class="bm-more-dates" onclick="BookingModal._moreDates()">${_esc(_t(SCH.more))}</button>`;
    }
    el.innerHTML = html;
  }

  // One tap: date + time chosen → confirm (or the sign-in gate).
  function _pickListSlot(dateStr, time) {
    _selectedDate = dateStr;
    _selectedSlot = time;
    _goToConfirm();
  }

  function _moreDates() {
    _listShown += LIST_PAGE;
    _renderDateList();
  }

  function _toggleView() {
    _viewMode = _viewMode === 'calendar' ? 'list' : 'calendar';
    if (_viewMode === 'calendar') {
      // Open the grid on the chosen date's month, or on the first month with slots.
      const ref = _selectedDate || _futureSlotDates()[0];
      if (ref) { const d = new Date(ref + 'T00:00:00'); _currentMonth = new Date(d.getFullYear(), d.getMonth(), 1); }
    }
    const body = _el('bookingModalBody');
    if (body) _renderSchedule(body);
    const t = _el('bmViewToggle');
    if (t) t.focus({ preventScroll: true });
  }

  function _renderCalendar() {
    const cal = _el('bmCalendar');
    if (!cal) return;

    const year  = _currentMonth.getFullYear();
    const month = _currentMonth.getMonth();
    const lang  = _lang();

    const mNames = MONTH_NAMES[lang] || MONTH_NAMES.en;
    const dNames = DAY_NAMES[lang] || DAY_NAMES.en;

    const firstDay  = new Date(year, month, 1);
    const lastDay   = new Date(year, month + 1, 0);
    const today     = new Date(); today.setHours(0,0,0,0);

    // Day of week of first day (Mon=0)
    let startDow = firstDay.getDay() - 1;
    if (startDow < 0) startDow = 6;

    let html = `<div class="bm-cal-nav">
      <button class="bm-cal-prev" onclick="BookingModal._prevMonth()" aria-label="${_s('prev_month')}">‹</button>
      <div class="bm-cal-month">${mNames[month]} ${year}</div>
      <button class="bm-cal-next" onclick="BookingModal._nextMonth()" aria-label="${_s('next_month')}">›</button>
    </div>
    <div class="bm-cal-grid">`;

    for (const d of dNames) {
      html += `<div class="bm-cal-dow">${d}</div>`;
    }

    // Empty cells before first day
    for (let i = 0; i < startDow; i++) {
      html += `<div class="bm-cal-cell bm-cal-empty"></div>`;
    }

    for (let d = 1; d <= lastDay.getDate(); d++) {
      const dateStr = `${year}-${String(month+1).padStart(2,'0')}-${String(d).padStart(2,'0')}`;
      const cellDate = new Date(year, month, d);
      const isPast   = cellDate < today;
      const hasSlots = _slots[dateStr] && _slots[dateStr].length > 0;
      const isSelected = _selectedDate === dateStr;

      let cls = 'bm-cal-cell';
      if (isPast)      cls += ' bm-cal-past';
      else if (hasSlots) cls += ' bm-cal-available';
      else             cls += ' bm-cal-unavailable';
      if (isSelected)  cls += ' bm-cal-selected';

      const onclick = (!isPast && hasSlots)
        ? `onclick="BookingModal._pickDate('${dateStr}')"`
        : '';

      html += `<div class="${cls}" ${onclick}>${d}</div>`;
    }

    html += `</div>`;
    cal.innerHTML = html;
  }

  // Fetch one availability window. One retry on a transient failure (Render cold
  // start, network). No retry when the API says SimplyBook's request limit is
  // reached (503 { code: 'sb_rate_limited' } or 429): every retry would only
  // spend more of the daily limit — the error is shown at once instead.
  async function _fetchSlotsRange(from, to, retries = 2, delayMs = 4000) {
    let lastErr;
    for (let i = 0; i < retries; i++) {
      try {
        const url = `${API_BASE}/api/booking/slots`
          + `?service_id=${encodeURIComponent(_selectedService)}`
          + `&from=${encodeURIComponent(from)}&to=${encodeURIComponent(to)}`;
        const res = await fetch(url);
        if (res.status === 429 || res.status === 503) {
          let code = '';
          try { code = ((await res.json()) || {}).code || ''; } catch (_) {}
          if (res.status === 429 || code === 'sb_rate_limited') {
            const busy = new Error(`HTTP ${res.status} ${code}`.trim());
            busy.busy = true;
            throw busy;
          }
        }
        if (!res.ok) throw new Error(`HTTP ${res.status}`);
        const data = await res.json();
        if (data && data.error) throw new Error(String(data.error));
        if (!data || !Array.isArray(data.slots)) throw new Error('Malformed response: no slots array');
        return data.slots;
      } catch (e) {
        lastErr = e;
        if (e && e.busy) throw e;
        if (i < retries - 1) await new Promise(r => setTimeout(r, delayMs));
      }
    }
    throw lastErr;
  }

  // Loads a rolling HORIZON_MONTHS window anchored on the displayed month.
  // Previously this requested a single calendar month, so a class whose next
  // session was in the following month rendered an entirely grey calendar.
  async function _loadSlotsForMonth(allowAutoAdvance = false) {
    const anchor = new Date(_currentMonth.getFullYear(), _currentMonth.getMonth(), 1);
    const today  = _todayMidnight();
    const start  = anchor < today ? today : anchor;
    // Last day of (anchor month + HORIZON_MONTHS - 1)
    const end    = new Date(anchor.getFullYear(), anchor.getMonth() + HORIZON_MONTHS, 0);

    const from = _fmtISO(start);
    const to   = _fmtISO(end);

    // Already covered by the cached window? Just re-render.
    if (!_slotsError && _loadedFrom && _loadedTo && from >= _loadedFrom && to <= _loadedTo) {
      _renderCalendar();
      _refreshSlotsPanel();
      _renderDateList();
      return;
    }

    _slotsError = false;
    _slotsBusy = false;
    _slotsLoading = true;

    const slotEl = _el('bmSlots');
    if (slotEl) {
      const loadingLabel = _t({
        ru: 'Загружаем расписание…',
        el: 'Φόρτωση διαθεσιμότητας…',
        en: 'Loading availability…'
      });
      slotEl.innerHTML = `<div class="bm-loading-small">`
        + `<div class="bm-spinner bm-spinner-sm"></div>`
        + `<div class="bm-slots-placeholder">${loadingLabel}</div></div>`;
    }

    // In order, at most SLOT_CHUNKS_PARALLEL at a time; after a "busy" answer the
    // remaining chunks are not requested at all.
    const chunks = _splitRange(start, end);
    const results = chunks.map(([f, t]) => ({ from: f, to: t, slots: null }));
    let next = 0;
    const worker = async () => {
      while (next < chunks.length && !_slotsBusy) {
        const i = next++;
        const [f, t] = chunks[i];
        try {
          results[i].slots = await _fetchSlotsRange(f, t);
        } catch (e) {
          if (e && e.busy) _slotsBusy = true;
          console.error('[BookingModal] Availability chunk failed',
            { service_id: _selectedService, from: f, to: t }, e);
        }
      }
    };
    await Promise.all(Array.from({ length: Math.min(SLOT_CHUNKS_PARALLEL, chunks.length) }, worker));

    const ok = results.filter(r => r.slots !== null);

    if (!ok.length) {
      _slotsError = true;
      _loadedFrom = null;
      _loadedTo   = null;
    } else {
      // Replace the whole cache — the new window fully defines what we know.
      _slots = {};
      for (const r of ok) {
        for (const slot of r.slots) {
          if (!slot || !slot.date || !slot.time) continue;
          if (!_slots[slot.date]) _slots[slot.date] = [];
          if (!_slots[slot.date].includes(slot.time)) _slots[slot.date].push(slot.time);
        }
      }
      // Only cache the contiguous span that actually loaded, so a failed chunk
      // never gets remembered as "no availability".
      let coveredTo = null;
      for (const r of results) {
        if (r.slots === null) break;
        coveredTo = r.to;
      }
      _loadedFrom = coveredTo ? from : null;
      _loadedTo   = coveredTo;
    }

    _slotsLoading = false;

    // If the displayed month has nothing but a later month does, go there.
    if (!_slotsError && allowAutoAdvance && !_selectedDate) {
      const prefix = _monthPrefix(_currentMonth);
      const future = _futureSlotDates();
      if (future.length && !future.some(k => k.startsWith(prefix))) {
        const first = new Date(future[0] + 'T00:00:00');
        _currentMonth = new Date(first.getFullYear(), first.getMonth(), 1);
      }
    }

    _renderCalendar();
    _refreshSlotsPanel();
    _renderDateList();
  }

  // Renders the right-hand panel based on the current availability state.
  // Replaces the old unconditional "Pick a date" placeholder, which gave users
  // no way to tell "no classes this month" apart from "loading failed".
  function _refreshSlotsPanel() {
    const slotEl = _el('bmSlots');
    if (!slotEl) return;

    if (_selectedDate && _slots[_selectedDate] && _slots[_selectedDate].length) {
      _renderSlots(_selectedDate);
      return;
    }

    if (_slotsError) {
      const msg = _slotsBusy ? _t({ ru: 'Запись сейчас перегружена. Попробуйте через несколько минут или напишите нам — запишем вручную.', en: 'Booking is very busy right now. Please try again in a few minutes, or message us and we\u2019ll book you in.' }) : _t({
        ru: 'Не удалось загрузить расписание',
        el: 'Αποτυχία φόρτωσης διαθεσιμότητας',
        en: "Couldn't load availability"
      });
      const retry = _t({ ru: 'Попробовать снова', el: 'Δοκιμάστε ξανά', en: 'Try again' });
      slotEl.innerHTML = `<div class="bm-slots-error">${msg}</div>`
        + `<button class="bm-continue-btn" onclick="BookingModal._retryLoadSlots()">${retry}</button>`;
      return;
    }

    const future = _futureSlotDates();

    if (!future.length) {
      // Distinguish "this class has nothing at all" from "the user paged forward
      // into a month the studio hasn't published a schedule for yet".
      const now = new Date();
      const browsingAhead = _currentMonth.getFullYear() > now.getFullYear()
        || (_currentMonth.getFullYear() === now.getFullYear() && _currentMonth.getMonth() > now.getMonth());

      if (browsingAhead) {
        const lang = _lang();
        const mIn  = (MONTH_NAMES_IN[lang] || MONTH_NAMES_IN.en)[_currentMonth.getMonth()];
        slotEl.innerHTML = `<div class="bm-slots-empty">${_t({
          ru: `Расписание на ${mIn} ещё не опубликовано. Вернитесь к ближайшим месяцам стрелкой ‹.`,
          el: `Το πρόγραμμα για τον ${mIn} δεν έχει δημοσιευθεί ακόμα. Γυρίστε πίσω με το ‹.`,
          en: `The schedule for ${mIn} hasn\u2019t been published yet. Use ‹ to go back to the nearest months.`
        })}</div>`;
        return;
      }

      slotEl.innerHTML = `<div class="bm-slots-empty">${_t({
        ru: 'Для этого класса пока нет запланированных занятий. Напишите нам — подскажем ближайшую дату.',
        el: 'Δεν υπάρχουν προγραμματισμένα μαθήματα ακόμα. Επικοινωνήστε μαζί μας.',
        en: 'No classes scheduled for this class yet. Contact us and we\u2019ll tell you the next date.'
      })}</div>`;
      return;
    }

    // Availability exists, just not in the month currently on screen.
    const prefix = _monthPrefix(_currentMonth);
    if (!future.some(k => k.startsWith(prefix))) {
      const first  = new Date(future[0] + 'T00:00:00');
      const lang   = _lang();
      const mIn    = (MONTH_NAMES_IN[lang] || MONTH_NAMES_IN.en)[first.getMonth()];
      const msg    = _t({
        ru: `В этом месяце занятий нет. Ближайшие — в ${mIn}.`,
        el: `Δεν υπάρχουν μαθήματα αυτόν τον μήνα. Τα επόμενα — τον ${mIn}.`,
        en: `No classes this month. The next ones are in ${mIn}.`
      });
      const go = _t({ ru: 'Показать →', el: 'Εμφάνιση →', en: 'Show →' });
      slotEl.innerHTML = `<div class="bm-slots-empty">${msg}</div>`
        + `<button class="bm-continue-btn" onclick="BookingModal._jumpToFirstAvailable()">${go}</button>`;
      return;
    }

    slotEl.innerHTML = `<div class="bm-slots-placeholder">${_t({
      ru: 'Выберите дату в календаре',
      el: 'Επιλέξτε ημέρα στο ημερολόγιο',
      en: 'Pick a date on the calendar'
    })}</div>`;
  }

  function _retryLoadSlots() {
    _resetSlotState();
    _renderCalendar();
    _loadSlotsForMonth(true);
  }

  function _jumpToFirstAvailable() {
    const future = _futureSlotDates();
    if (!future.length) return;
    const first = new Date(future[0] + 'T00:00:00');
    _currentMonth = new Date(first.getFullYear(), first.getMonth(), 1);
    _selectedDate = null;
    _selectedSlot = null;
    _renderCalendar();
    _loadSlotsForMonth(false);
  }

  function _pickDate(dateStr) {
    _selectedDate = dateStr;
    _selectedSlot = null;
    _renderCalendar();
    _renderSlots(dateStr);
  }

  function _renderSlots(dateStr) {
    const slotEl = _el('bmSlots');
    if (!slotEl) return;

    const times = _slots[dateStr] || [];
    const lang  = _lang();

    if (times.length === 0) {
      slotEl.innerHTML = `<div class="bm-slots-empty">${lang === 'ru' ? 'Нет свободного времени' : lang === 'el' ? 'Δεν υπάρχουν θέσεις' : 'No slots available'}</div>`;
      return;
    }

    // Format date nicely
    const d = new Date(dateStr + 'T00:00:00');
    const options = { weekday: 'long', day: 'numeric', month: 'long' };
    const locale  = lang === 'ru' ? 'ru-RU' : lang === 'el' ? 'el-GR' : 'en-GB';
    const dateLabel = d.toLocaleDateString(locale, options);

    let html = `<div class="bm-slots-date">${dateLabel}</div><div class="bm-slots-grid">`;
    for (const t of times.sort()) {
      const label = t.slice(0,5); // "19:00"
      const isSelected = _selectedSlot === t;
      const cls = 'bm-slot' + (isSelected ? ' bm-slot-selected' : '');
      html += `<button class="${cls}" onclick="BookingModal._pickSlot('${t}')">${label}</button>`;
    }
    html += `</div>`;

    // Continue button
    if (_selectedSlot) {
      const contLabel = lang === 'ru' ? 'Продолжить' : lang === 'el' ? 'Συνέχεια' : 'Continue';
      html += `<button class="bm-continue-btn" onclick="BookingModal._goToConfirm()">${contLabel}</button>`;
    }

    slotEl.innerHTML = html;
  }

  function _pickSlot(time) {
    _selectedSlot = time;
    _renderSlots(_selectedDate);
  }

  function _prevMonth() {
    _currentMonth.setMonth(_currentMonth.getMonth() - 1);
    _selectedDate = null;
    _selectedSlot = null;
    _renderCalendar();
    _loadSlotsForMonth();
  }

  function _nextMonth() {
    _currentMonth.setMonth(_currentMonth.getMonth() + 1);
    _selectedDate = null;
    _selectedSlot = null;
    _renderCalendar();
    _loadSlotsForMonth();
  }


  // ── Payment display (nothing is charged here) ─────────────────
  // How the class will be paid: Class Pass / Starter Pack VIBES or at the studio.
  // Data: /api/me/vibes + the client's future bookings; the plan itself is in pay-plan.js.
  // The word VIBES is shown only to clients who have usable VIBES.
  let _payCache = null;   // { at, vibes, bookings }
  let _lastPlan = null;

  async function _payData() {
    const token = _getToken();
    if (!token) return null;
    if (_payCache && Date.now() - _payCache.at < 30000) return _payCache;
    const h = { 'Authorization': `Bearer ${token}` };
    const get = (u) => fetch(`${API_BASE}${u}`, { headers: h })
      .then(r => r.ok ? r.json() : null).catch(() => null);
    const [vibes, bk] = await Promise.all([get('/api/me/vibes'), get('/api/client/bookings?upcoming=true')]);
    _payCache = { at: Date.now(), vibes, bookings: (bk && bk.bookings) || [] };
    return _payCache;
  }

  function _payDate(iso) {
    if (!iso) return '';
    const lang = _lang();
    const locale = lang === 'ru' ? 'ru-RU' : lang === 'el' ? 'el-GR' : 'en-GB';
    const d = new Date(String(iso).slice(0, 10) + 'T12:00:00');
    const o = { day: 'numeric', month: 'long' };
    if (d.getFullYear() !== new Date().getFullYear()) o.year = 'numeric';
    // ru-RU adds «г.» after the year; the texts put their own full stop → «г..». Drop it.
    return d.toLocaleDateString(locale, o).replace(/\.$/, '');
  }

  // Lot name from the terms dictionary: «абонемент MP8» / «Стартер пак SP2» / Class Pass MP8.
  function _lotName(lot, form) {
    if (!lot) return '';
    const code = String(lot.source_label || '').split(' · ')[0].trim();
    const type = lot.source_type === 'membership' ? 'pass' : lot.source_type === 'starter_pack' ? 'starter' : null;
    if (!type) return _k('pay_bonus', 'Gift VIBES');
    const lang = _lang();
    const terms = window.SVS_TERMS || {};
    let name;
    if (form === 'Nom') name = (terms[lang]?.[type + '_line'] || terms.en?.[type + '_line'] || {}).nom;
    else {
      const e = terms[lang]?.[type] || terms.en?.[type] || {};
      name = e[form || 'nom'] || e.nom;
    }
    name = name || (type === 'pass' ? 'Class Pass' : 'Starter Pack');
    return code ? name + ' ' + code : name;
  }

  function _payFill(str, v) {
    return String(str).replace(/\{(Lot|lot)(?::([a-z_]+))?\}|\{([a-z]+)\}/g, (m, lk, form, key) => {
      if (lk) return _esc(_lotName(v.lot, lk === 'Lot' ? 'Nom' : (form || 'nom')));
      return key in v ? v[key] : m;
    });
  }

  // HTML for the payment box. `ctx` = 'confirm' | 'success' | 'guest'.
  function _payHtml(plan, ctx) {
    const label = `<span class="bm-pay-label">${_esc(_k('pay_title', 'Payment'))}</span>`;
    const isFree = (plan && plan.kind === 'free')
      || (ctx === 'guest' && window.SVSPayPlan && SVSPayPlan.isFreeDay && SVSPayPlan.isFreeDay({
        date: _selectedDate,
        price: _services?.find(s => String(s.id) === String(_selectedService))?.price,
      }));
    if (isFree) {
      const freeKey = ctx === 'success' ? 'pay_success_free_yogaday' : 'pay_free_yogaday';
      return `${label}<p class="bm-pay-main bm-pay-main--pass">${_esc(_k(freeKey, 'Free class — Open Yoga Day (13.12). No VIBES will be deducted.'))}</p>`;
    }
    if (ctx === 'guest') {
      return `${label}<p class="bm-pay-main">${_esc(_k('pay_guest'))}</p>
        <button type="button" class="bm-link-btn bm-pay-link" onclick="BookingModal._focusLogin()">${_esc(_k('pay_guest_login'))}</button>`;
    }
    if (!plan) return '';
    const v = {
      lot: plan.lot, n: Math.min(plan.covered || 0, (window.SVSPayPlan && SVSPayPlan.CLASS_VIBES) || 20), left: plan.left, have: plan.covered, miss: plan.due,
      d: _esc(_payDate(plan.expiry)), c: _esc(_payDate(_selectedDate)),
      note: '',
    };
    const pricing = (txt) => `<a class="bm-pay-link" href="/pricing">${_esc(txt)}</a>`;
    // Bonus VIBES (e.g. a birthday gift) are the client's real balance: shown, own wording,
    // and no "buy a Class Pass" push.
    const bonus = !!plan.lot && plan.lot.source_type !== 'membership' && plan.lot.source_type !== 'starter_pack';
    const K = (key) => (bonus && _k(key + '_bonus') !== key + '_bonus') ? _k(key + '_bonus') : _k(key);
    let main = '', extra = '', tone = 'studio';
    switch (plan.kind) {
      case 'full':
        tone = 'pass';
        if (ctx === 'success') { main = _payFill(_esc(K('pay_success_full')), v); break; }
        v.note = plan.withBookings ? _esc(_k('pay_with_bookings')) : '';
        main = _payFill(_esc(K('pay_full')), v);
        if (plan.expiry) main += ' ' + _payFill(_esc(_k('pay_until')), v);
        extra = `<p class="bm-pay-alt">${_esc(_k('pay_or_studio'))}</p>`;
        break;
      case 'partial':
        tone = 'warn';
        v.note = plan.withBookings ? _esc(_k('pay_partial_note')) : '';
        main = _payFill(_esc(K('pay_partial')), v);
        break;
      case 'used':
        tone = 'warn';
        main = _payFill(_esc(K('pay_used')), v);
        break;
      case 'expired': {
        tone = 'warn';
        const act = plan.lot && plan.lot.source_type === 'membership' ? 'pay_renew' : 'pay_buy';
        v.action = pricing(_k(act));
        // «действуют до {d}» — только если срок реально задан (бонусные VIBES обычно бессрочные).
        main = plan.expiry ? _payFill(_esc(K('pay_expired')), v) : _esc(_k('pay_studio'));
        break;
      }
      case 'event':
        // Special event: own price; its VIBES cost is confirmed by the administrator.
        v.eur = _esc(String(Math.round(plan.eur)));
        main = _payFill(_esc(_k(plan.hasVibes ? 'pay_event' : 'pay_event_studio')), v);
        break;
      case 'unknown':
        main = _esc(_k('pay_unknown'));
        break;
      default: // 'none' — no VIBES: never mention them
        main = _esc(_k('pay_studio'));
        if (ctx !== 'success') extra = pricing(_k('pay_studio_hint'));
    }
    return `${label}<p class="bm-pay-main bm-pay-main--${tone}">${main}</p>${extra}`;
  }

  function _paintPay(id, plan, ctx) {
    const box = _el(id);
    if (!box) return;
    const html = _payHtml(plan, ctx);
    box.innerHTML = html;
    box.hidden = !html;
    box.dataset.kind = ctx === 'guest' ? 'guest' : (plan ? plan.kind : '');
    box.classList.remove('bm-pay--loading');
  }

  async function _loadPay() {
    const box = _el('bmPayBox');
    if (!box) return;
    const svcPrice = _services?.find(s => String(s.id) === String(_selectedService))?.price;
    if (window.SVSPayPlan && SVSPayPlan.isFreeDay && SVSPayPlan.isFreeDay({ date: _selectedDate, price: svcPrice })) {
      const freePlan = { kind: 'free', price: 0, freeDate: SVSPayPlan.localDate(_selectedDate) };
      _lastPlan = freePlan;
      _paintPay('bmPayBox', freePlan, 'confirm');
      return;
    }
    box.classList.add('bm-pay--loading');
    box.innerHTML = `<span class="bm-pay-label">${_esc(_k('pay_title', 'Payment'))}</span><span class="bm-pay-skel"></span>`;
    const want = _selectedService + '|' + _selectedDate + '|' + _selectedSlot;
    const data = await _payData();
    if (want !== _selectedService + '|' + _selectedDate + '|' + _selectedSlot || _step !== 'confirm') return;
    const plan = window.SVSPayPlan
      ? SVSPayPlan.planPayment(data && data.vibes, data && data.bookings, {
          date: _selectedDate, time: _selectedSlot, service_id: _selectedService,
          price: _services?.find(s => String(s.id) === String(_selectedService))?.price,
        })
      : null;
    _lastPlan = plan;
    _paintPay('bmPayBox', plan, 'confirm');
  }

  // "Have a Class Pass? Sign in…" — the sign-in form is right below; take the visitor there.
  function _focusLogin() {
    if (_el('bmIaLoginForm')?.classList.contains('bm-ia-hidden')) _switchAuthTab('login');
    _showForgot(false);
    // Code mode (main): focus the email / code field of the one-time-code form.
    const ec = _el('bmEcHost');
    if (ec && !ec.hidden && ec.querySelector('input')) {
      ec.scrollIntoView({ block: 'center', behavior: 'smooth' });
      const f = ec.querySelector('input');
      setTimeout(() => f.focus({ preventScroll: true }), 250);
      return;
    }
    const slot = _el('bmGoogleSlot');
    if (slot) slot.scrollIntoView({ block: 'center', behavior: 'smooth' });
    const email = _el('bmIaEmail');
    if (email) setTimeout(() => email.focus({ preventScroll: true }), 250);
  }

  // ── Confirm step ──────────────────────────────────────────────
  function _renderConfirm(body) {
    const service = _services?.find(s => String(s.id) === String(_selectedService));
    const lang    = _lang();
    const locale  = lang === 'ru' ? 'ru-RU' : lang === 'el' ? 'el-GR' : 'en-GB';

    const d = new Date(_selectedDate + 'T00:00:00');
    const dateStr = d.toLocaleDateString(locale, { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' });
    const timeStr = _selectedSlot?.slice(0,5);

    const labels = {
      confirm: { en: _k('bm_confirm_btn'), ru: _k('bm_confirm_btn'), el: _k('bm_confirm_btn') },
      back:    { en: '← Change time', ru: '← Другое время', el: '← Αλλαγή ώρας' },
      booking: { en: _k('bm_your_booking'), ru: _k('bm_your_booking'), el: _k('bm_your_booking') },
      class:   { en: 'Class', ru: 'Занятие', el: 'Μάθημα' },
      date:    { en: 'Date', ru: 'Дата', el: 'Ημερομηνία' },
      time:    { en: 'Time', ru: 'Время', el: 'Ώρα' },
    };
    const L = (k) => labels[k]?.[lang] || labels[k]?.en;
    const confirmThumb = service?.picture
      ? `<img class="bm-confirm-thumb" src="${_esc(_sbImg(service.picture, 144, 144))}" data-svs-orig="${_esc(service.picture)}" alt="" onerror="if(window.svsImgFallback&&svsImgFallback(this))return;this.style.display='none'">`
      : '';

    body.innerHTML = `
      <div class="bm-confirm-header">
        <button type="button" class="bm-back-btn" onclick="BookingModal._goToSchedule()">${L('back')}</button>
        <h2 class="bm-title">${L('booking')}</h2>
      </div>
      <div class="bm-confirm-card">
        <div class="bm-confirm-class-head">
          ${confirmThumb}
          <div class="bm-confirm-class-name">${_esc(_svcName(service))}</div>
        </div>
        <div class="bm-confirm-row">
          <span class="bm-confirm-label">${L('date')}</span>
          <span class="bm-confirm-value">${dateStr}</span>
        </div>
        <div class="bm-confirm-row">
          <span class="bm-confirm-label">${L('time')}</span>
          <span class="bm-confirm-value">${timeStr}</span>
        </div>
        ${service?.duration ? `<div class="bm-confirm-row">
          <span class="bm-confirm-label">${_s('duration')}</span>
          <span class="bm-confirm-value">${service.duration} ${_s('min')}</span>
        </div>` : ''}
        ${service?.price > 0 ? `<div class="bm-confirm-row">
          <span class="bm-confirm-label">${_s('price')}</span>
          <span class="bm-confirm-value">€${service.price.toFixed(0)}</span>
        </div>` : ''}
      </div>
      <div id="bmPayBox" class="bm-pay" aria-live="polite"></div>
      <p class="bm-confirm-note">${_esc(_k('bm_cancel_rule'))}</p>
      <div id="bmConfirmError" class="bm-error-msg" style="display:none"></div>
      <button class="bm-confirm-btn" id="bmConfirmBtn" onclick="BookingModal._submitBooking()">
        ${L('confirm')}
      </button>`;
  }

  async function _submitBooking() {
    const token = _getToken();
    if (!token) {
      // Save booking context so we can resume after login
      try {
        localStorage.setItem('svs_pending_booking', JSON.stringify({
          service_id: _selectedService,
          date:       _selectedDate,
          time:       _selectedSlot
        }));
      } catch (_) {}
      await _renderAuthGate();
      return;
    }

    const btn = _el('bmConfirmBtn');
    const errEl = _el('bmConfirmError');
    if (btn) { btn.disabled = true; btn.textContent = '...'; }
    if (errEl) errEl.style.display = 'none';

    // Ensure services loaded so we can resolve unit_id
    if (!_services) {
      try {
        const r = await fetch(`${API_BASE}/api/booking/services`, {
          headers: { 'Authorization': `Bearer ${token}` }
        });
        const d = await r.json();
        _services = d.services || [];
        _servicesApiOrder = d.order || null;
      } catch(e) { _services = []; }
    }

    const service = _services?.find(s => String(s.id) === String(_selectedService));
    const unit_id = service?.unit_ids?.[0] ? parseInt(service.unit_ids[0]) : null;

    // SimplyBook sometimes needs 20–30 s to create a booking. Tell the client we
    // are still working instead of leaving a bare "..." button, and stop waiting
    // after 60 s with a hint to check "My bookings" (the booking may still go through).
    const _ru = _lang() === 'ru';
    const _slowTimer = setTimeout(() => {
      if (btn) btn.textContent = _ru ? 'Подтверждаем запись… ещё несколько секунд' : 'Confirming your booking… a few more seconds';
    }, 6000);
    const _ctrl = typeof AbortController === 'function' ? new AbortController() : null;
    const _abortTimer = _ctrl ? setTimeout(() => _ctrl.abort(), 60000) : null;

    try {
      const res = await fetch(`${API_BASE}/api/booking/book`, {
        signal: _ctrl ? _ctrl.signal : undefined,
        method: 'POST',
        headers: { 'Content-Type': 'application/json', 'Authorization': `Bearer ${token}` },
        body: JSON.stringify({
          service_id: _selectedService,
          unit_id,
          date: _selectedDate,
          time: _selectedSlot,
          lang: _bookLang()
        })
      });
      const data = await res.json();
      clearTimeout(_slowTimer); if (_abortTimer) clearTimeout(_abortTimer);
      if (!res.ok || !data.ok) throw new Error(data.error || 'Booking failed');

      _lastBooking = data.booking;
      _payCache = null; // the new booking changes the balance estimate
      _track('booking_done', {
        service_id: String(_selectedService), class_name: service?.name || undefined,
        class_date: _selectedDate, class_time: _selectedSlot,
        booking_id: data.booking?.id != null ? String(data.booking.id) : undefined,
      });
      _renderStep('success');
      try { window.dispatchEvent(new CustomEvent('svs:booking-created')); } catch (_) {}
    } catch (err) {
      clearTimeout(_slowTimer); if (_abortTimer) clearTimeout(_abortTimer);
      if (btn) { btn.disabled = false; btn.textContent = _k('bm_confirm_btn'); }
      if (err && err.name === 'AbortError' && errEl) {
        errEl.textContent = _ru
          ? 'Бронирование заняло дольше обычного. Запись могла пройти — загляните в «Мои записи» в кабинете, прежде чем записываться ещё раз.'
          : 'This is taking longer than usual. Your booking may have gone through — please check My bookings in your account before trying again.';
        errEl.style.display = '';
        return;
      }
      if (errEl) {
        // Show human-friendly error message
        const rawMsg = err.message || 'Booking failed';
        let friendlyMsg = rawMsg;
        // Messages from the booking backend are English-only; show the
        // translated generic text unless the page itself is in English.
        if (_lang() !== 'en' || rawMsg === 'Booking failed'
            || rawMsg.toLowerCase().includes('unexpected') || rawMsg.toLowerCase().includes('error')) {
          friendlyMsg = _k('bm_failed', _s('booking_failed'));
        }
        errEl.textContent = friendlyMsg;
        errEl.style.display = '';
        errEl.style.animation = 'none';
        errEl.offsetHeight; // reflow
        errEl.style.animation = '';
      }
    }
  }

  // ── Success step ──────────────────────────────────────────────
  let _lastBooking = null;

  // Studio time (Asia/Nicosia) → UTC "YYYYMMDDTHHMMSSZ" for calendar links.
  function _nicosiaUTC(dateStr, timeStr, addMin) {
    const [y, mo, d] = dateStr.split('-').map(Number);
    const [h, mi] = (timeStr || '00:00').split(':').map(Number);
    const guess = Date.UTC(y, mo - 1, d, h, mi + (addMin || 0));
    let off = 0;
    try {
      const p = {};
      new Intl.DateTimeFormat('en-GB', { timeZone: 'Asia/Nicosia', hourCycle: 'h23', year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit' })
        .formatToParts(new Date(guess)).forEach(x => { p[x.type] = x.value; });
      off = Date.UTC(+p.year, +p.month - 1, +p.day, +p.hour, +p.minute) - guess;
    } catch (_) { off = 2 * 3600e3; }
    return new Date(guess - off).toISOString().replace(/[-:]/g, '').replace(/\.\d{3}/, '');
  }
  function _calEvent(service) {
    const dur = Number(service?.duration) || 60;
    const title = _svcName(service) + ' — Soul Vibe Space';
    const details = _k('bm_arrive') + '\n' + _k('bm_how_cancel') + '\n' + location.origin + '/account';
    return {
      title, details,
      start: _nicosiaUTC(_selectedDate, _selectedSlot),
      end:   _nicosiaUTC(_selectedDate, _selectedSlot, dur),
      location: 'Soul Vibe Space, ' + STUDIO_ADDRESS,
    };
  }
  function _googleCalUrl(ev) {
    return 'https://calendar.google.com/calendar/render?action=TEMPLATE'
      + '&text=' + encodeURIComponent(ev.title)
      + '&dates=' + ev.start + '/' + ev.end
      + '&details=' + encodeURIComponent(ev.details)
      + '&location=' + encodeURIComponent(ev.location)
      + '&ctz=Asia%2FNicosia';
  }
  function _icsEsc(v) { return String(v).replace(/\\/g, '\\\\').replace(/\n/g, '\\n').replace(/([,;])/g, '\\$1'); }
  function _downloadIcs() {
    const service = _services?.find(s => String(s.id) === String(_selectedService));
    const ev = _calEvent(service);
    const stamp = new Date().toISOString().replace(/[-:]/g, '').replace(/\.\d{3}/, '');
    const ics = [
      'BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//Soul Vibe Space//Booking//EN', 'CALSCALE:GREGORIAN', 'METHOD:PUBLISH',
      'BEGIN:VEVENT',
      'UID:svs-' + (_lastBooking?.id || (_selectedDate + '-' + _selectedSlot + '-' + _selectedService)) + '@soulvibespace',
      'DTSTAMP:' + stamp, 'DTSTART:' + ev.start, 'DTEND:' + ev.end,
      'SUMMARY:' + _icsEsc(ev.title), 'DESCRIPTION:' + _icsEsc(ev.details), 'LOCATION:' + _icsEsc(ev.location),
      'BEGIN:VALARM', 'TRIGGER:-PT2H', 'ACTION:DISPLAY', 'DESCRIPTION:' + _icsEsc(ev.title), 'END:VALARM',
      'END:VEVENT', 'END:VCALENDAR', ''
    ].join('\r\n');
    const url = URL.createObjectURL(new Blob([ics], { type: 'text/calendar;charset=utf-8' }));
    const a = document.createElement('a');
    a.href = url; a.download = 'soul-vibe-space-' + _selectedDate + '.ics';
    document.body.appendChild(a); a.click(); a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 2000);
  }

  function _renderSuccess(body) {
    const lang = _lang();
    const service = _services?.find(s => String(s.id) === String(_selectedService));
    const timeStr = _selectedSlot?.slice(0,5);
    const d = new Date(_selectedDate + 'T00:00:00');
    const locale = lang === 'ru' ? 'ru-RU' : lang === 'el' ? 'el-GR' : 'en-GB';
    const dateStr = d.toLocaleDateString(locale, { weekday: 'long', day: 'numeric', month: 'long' });
    const ev = _calEvent(service);
    const calIcon = '<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="3" y="4" width="18" height="18" rx="3"/><line x1="16" y1="2" x2="16" y2="6"/><line x1="8" y1="2" x2="8" y2="6"/><line x1="3" y1="10" x2="21" y2="10"/></svg>';

    body.innerHTML = `
      <div class="bm-success">
        <div class="bm-success-icon">✓</div>
        <h2 class="bm-success-title">${_esc(_k('bm_success_title'))}</h2>
        <div class="bm-success-detail">${_esc(_svcName(service))}</div>
        <div class="bm-success-detail">${_esc(dateStr)} · ${timeStr}</div>
        <div id="bmSuccessPay" class="bm-pay bm-pay--success" hidden></div>
        <ul class="bm-success-info">
          <li><span class="bm-success-info-label">${_esc(_k('bm_address_label'))}</span>
            <span>Soul Vibe Space, ${_esc(_k('bm_address'))} · <a href="${STUDIO_MAP_URL}" target="_blank" rel="noopener">${_esc(_k('bm_map'))}</a></span></li>
          <li>${_esc(_k('bm_arrive'))}</li>
          <li>${_esc(_k('bm_how_cancel'))}</li>
        </ul>
        <p class="bm-success-cal-title">${calIcon} ${_esc(_k('bm_add_cal'))}</p>
        <div class="bm-success-cal">
          <a class="bm-cal-btn" href="${_googleCalUrl(ev)}" target="_blank" rel="noopener">${_esc(_k('bm_cal_google'))}</a>
          <button type="button" class="bm-cal-btn" onclick="BookingModal._downloadIcs()">${_esc(_k('bm_cal_ics'))}</button>
        </div>
        <div class="bm-success-actions">
          <a class="bm-confirm-btn" href="/account#bookings">${_esc(_k('bm_my_bookings'))}</a>
          <button class="bm-back-btn" onclick="BookingModal._goToServices()">${_esc(_k('bm_another'))}</button>
          <button class="bm-link-btn" onclick="BookingModal.close()">${_esc(_k('bm_done'))}</button>
        </div>
      </div>`;
  }

  // ── Navigation ────────────────────────────────────────────────
  function _goBack() {
    _selectedService = null;
    _selectedDate = null;
    _selectedSlot = null;
    _renderStep('services');
  }

  // Пилюля-фильтр в «Выберите занятие»: перерисовываем список без загрузки.
  function _filterServices(key) {
    _svcFilter = key || '';
    const body = _el('bookingModalBody');
    if (body && _services) _renderServices(body);
  }

  function _goToServices() {
    _selectedService = null;
    _selectedDate = null;
    _selectedSlot = null;
    _renderStep('services');
  }

  // Going back to the calendar (from the confirm step or from the sign-in
  // gate) keeps the chosen date and time highlighted, so the visitor can just
  // press Continue again instead of picking everything from scratch.
  function _goToSchedule() {
    if (_selectedDate) {
      const d = new Date(_selectedDate + 'T00:00:00');
      if (!isNaN(d)) _currentMonth = new Date(d.getFullYear(), d.getMonth(), 1);
    }
    _renderStep('schedule');
  }

  function _goToScheduleOrServices() {
    // If we have a selected service, go back to schedule; otherwise services list
    if (_selectedService && _services) {
      _goToSchedule();
    } else {
      _goToServices();
    }
  }

  function _goToConfirm() {
    if (!_selectedDate || !_selectedSlot) return;
    // Check auth before showing confirm
    if (!_getToken()) {
      try {
        localStorage.setItem('svs_pending_booking', JSON.stringify({
          service_id: _selectedService, date: _selectedDate, time: _selectedSlot
        }));
      } catch(_) {}
      _renderAuthGate();
      return;
    }
    _renderStep('confirm');
  }

  async function _renderAuthGate(defaultTab) {
    const body = _el('bookingModalBody');
    if (!body) return;
    _step = 'auth';
    const lang = _lang();
    const tab  = defaultTab || 'login';

    const L = {
      en: {
        back: '← Back',
        title_login: 'Sign in to book',
        title_reg: 'Create account',
        tab_login: 'Sign In',
        tab_reg: 'Register',
        google: 'Continue with Google',
        or: 'or',
        email: 'Email',
        pw: 'Password',
        name: 'Full Name',
        phone: 'Phone',
        login_btn: 'Sign In',
        reg_btn: 'Create Account',
        wa: 'Contact admin via WhatsApp',
        terms_text: 'I agree with Soul Vibe Space',
        terms_link: 'Terms & Conditions',
        newsletter_text: 'Subscribe to receive our promotions, offers and relevant information.',
      },
      ru: {
        back: '← Назад',
        title_login: 'Войдите для записи',
        title_reg: 'Создать аккаунт',
        tab_login: 'Войти',
        tab_reg: 'Регистрация',
        google: 'Войти через Google',
        or: 'или',
        email: 'Email',
        pw: 'Пароль',
        name: 'Имя и фамилия',
        phone: 'Телефон',
        login_btn: 'Войти',
        reg_btn: 'Создать аккаунт',
        wa: 'Написать администратору',
        terms_text: 'Я принимаю',
        terms_link: 'Условия использования',
        newsletter_text: 'Подписаться на акции, предложения и новости студии.',
      },
      el: {
        back: '← Πίσω',
        title_login: 'Σύνδεση για κράτηση',
        title_reg: 'Δημιουργία λογαριασμού',
        tab_login: 'Σύνδεση',
        tab_reg: 'Εγγραφή',
        google: 'Συνέχεια με Google',
        or: 'ή',
        email: 'Email',
        pw: 'Κωδικός',
        name: 'Ονοματεπώνυμο',
        phone: 'Τηλέφωνο',
        login_btn: 'Σύνδεση',
        reg_btn: 'Δημιουργία',
        wa: 'Επικοινωνία με διαχειριστή',
        terms_text: 'Συμφωνώ με τους',
        terms_link: 'Όρους & Προϋποθέσεις',
        newsletter_text: 'Εγγραφή για προσφορές και νέα του στούντιο.',
      }
    };
    const m = L[lang] || L.en;

    // Remind the visitor what they are booking: class, date and time.
    const ctxService = _services?.find(s => String(s.id) === String(_selectedService));
    let ctxHtml = '';
    if (ctxService && _selectedDate && _selectedSlot) {
      const loc = lang === 'ru' ? 'ru-RU' : lang === 'el' ? 'el-GR' : 'en-GB';
      const dStr = new Date(_selectedDate + 'T00:00:00').toLocaleDateString(loc, { weekday: 'short', day: 'numeric', month: 'long' });
      ctxHtml = `<div class="bm-auth-context">
          <span class="bm-auth-context-label">${_esc(_k('bm_booking_for'))}</span>
          <span class="bm-auth-context-name">${_esc(_svcName(ctxService))}</span>
          <span class="bm-auth-context-when">${_esc(dStr)} · ${_esc(_selectedSlot.slice(0, 5))}</span>
        </div>
        <div class="bm-pay bm-pay--guest" data-kind="guest">${_payHtml(null, 'guest')}</div>`;
    }

    body.innerHTML = `
      <div class="bm-inline-auth">
        <button class="bm-back-btn" onclick="BookingModal._goToScheduleOrServices()" style="margin-bottom:16px">${m.back}</button>
        <h2 class="bm-title bm-auth-title">${tab === 'register' ? m.title_reg : _esc(_k('bm_login_title', m.title_login))}</h2>
        ${ctxHtml}

        <!-- Main way in: a one-time code by email (email-login.js) -->
        <div class="svs-ec" id="bmEcHost"></div>
        <div class="bm-ia-divider svs-ec-divider" id="bmEcDivider"><span>${m.or}</span></div>

        <!-- Google — the real Google button is mounted into this slot by
             _mountGoogleButton(). The button below is only a fallback for when
             Google's script cannot load at all. -->
        <div id="bmGoogleSlot" class="bm-google-slot"></div>
        <button class="bm-google-btn" id="bmGoogleFallback" onclick="BookingModal._bmGoogleSignIn()" hidden>
          <svg width="18" height="18" viewBox="0 0 24 24" xmlns="http://www.w3.org/2000/svg"><path d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92c-.26 1.37-1.04 2.53-2.21 3.31v2.77h3.57c2.08-1.92 3.28-4.74 3.28-8.09z" fill="#4285F4"/><path d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.57-2.77c-.98.66-2.23 1.06-3.71 1.06-2.86 0-5.29-1.93-6.16-4.53H2.18v2.84C3.99 20.53 7.7 23 12 23z" fill="#34A853"/><path d="M5.84 14.09c-.22-.66-.35-1.36-.35-2.09s.13-1.43.35-2.09V7.07H2.18C1.43 8.55 1 10.22 1 12s.43 3.45 1.18 4.93l3.66-2.84z" fill="#FBBC05"/><path d="M12 5.38c1.62 0 3.06.56 4.21 1.64l3.15-3.15C17.45 2.09 14.97 1 12 1 7.7 1 3.99 3.47 2.18 7.07l3.66 2.84c.87-2.6 3.3-4.53 6.16-4.53z" fill="#EA4335"/></svg>
          ${m.google}
        </button>
        <div id="bmGoogleErr" class="bm-ia-error"></div>

        <!-- Old way in: email + password (opens from «Войти по паролю» below) -->
        <div class="svs-ec-pw" id="bmPwArea">
        <div class="bm-ia-divider"><span>${m.or}</span></div>
        <div class="bm-inline-auth-tabs">
          <button class="bm-ia-tab${tab==='login'?' bm-ia-tab-active':''}" id="bmIaTabLogin" onclick="BookingModal._switchAuthTab('login')">${m.tab_login}</button>
          <button class="bm-ia-tab${tab==='register'?' bm-ia-tab-active':''}" id="bmIaTabReg" onclick="BookingModal._switchAuthTab('register')">${m.tab_reg}</button>
        </div>

        <!-- Login form -->
        <form id="bmIaLoginForm" class="bm-ia-form${tab==='login'?'':' bm-ia-hidden'}" onsubmit="event.preventDefault();BookingModal._bmLogin()">
          <div class="bm-ia-field">
            <label class="bm-ia-label">${m.email}</label>
            <input class="bm-ia-input" id="bmIaEmail" type="email" autocomplete="email" required placeholder="your@email.com" />
          </div>
          <div class="bm-ia-field">
            <label class="bm-ia-label">${m.pw}</label>
            <input class="bm-ia-input" id="bmIaPassword" type="password" autocomplete="current-password" required placeholder="••••••••" />
          </div>
          <div id="bmIaLoginErr" class="bm-ia-error"></div>
          <button type="submit" class="bm-confirm-btn" id="bmIaLoginBtn">${m.login_btn}</button>
          <button type="button" class="bm-link-btn bm-forgot-link" onclick="BookingModal._showForgot(true)">${_esc(_k('bm_forgot'))}</button>
        </form>

        <!-- Forgot password: POST /api/auth/forgot-password (SimplyBook sends the reset email) -->
        <form id="bmIaForgotForm" class="bm-ia-form bm-ia-hidden" onsubmit="event.preventDefault();BookingModal._bmForgot()">
          <p class="bm-ia-forgot-title">${_esc(_k('bm_forgot_title'))}</p>
          <p class="bm-ia-forgot-info">${_esc(_k('bm_forgot_info'))}</p>
          <div class="bm-ia-field">
            <label class="bm-ia-label" for="bmIaForgotEmail">${m.email}</label>
            <input class="bm-ia-input" id="bmIaForgotEmail" type="email" autocomplete="email" required placeholder="your@email.com" />
          </div>
          <div id="bmIaForgotMsg" class="bm-ia-error" role="status"></div>
          <button type="submit" class="bm-confirm-btn" id="bmIaForgotBtn">${_esc(_k('bm_forgot_btn'))}</button>
          <button type="button" class="bm-link-btn" onclick="BookingModal._showForgot(false)">${_esc(_k('bm_back_to_login'))}</button>
        </form>

        <!-- Register form -->
        <form id="bmIaRegForm" class="bm-ia-form${tab==='register'?'':' bm-ia-hidden'}" onsubmit="event.preventDefault();BookingModal._bmRegister()">
          <div class="bm-ia-field">
            <label class="bm-ia-label">${m.name}</label>
            <input class="bm-ia-input" id="bmIaName" type="text" autocomplete="name" required placeholder="Anna Smith" />
          </div>
          <div class="bm-ia-field">
            <label class="bm-ia-label">${m.email}</label>
            <input class="bm-ia-input" id="bmIaRegEmail" type="email" autocomplete="email" required placeholder="your@email.com" />
          </div>
          <div class="bm-ia-field">
            <label class="bm-ia-label">${m.phone}</label>
            <input class="bm-ia-input" id="bmIaPhone" type="tel" autocomplete="tel" required placeholder="+357..." />
          </div>
          <div class="bm-ia-field">
            <label class="bm-ia-label">${m.pw}</label>
            <input class="bm-ia-input" id="bmIaRegPassword" type="password" autocomplete="new-password" placeholder="••••••••" />
          </div>
          <div class="bm-ia-consent">
            <label class="bm-ia-consent-label">
              <input type="checkbox" id="bmIaTerms" required class="bm-ia-checkbox" />
              <span>${window.SVS_I18N ? SVS_I18N.t('consent_terms') : `${m.terms_text} <a href="/terms" target="_blank" class="bm-ia-link">${m.terms_link}</a> <span class="bm-ia-required">*</span>`}</span>
            </label>
            <label class="bm-ia-consent-label" style="margin-top:8px">
              <input type="checkbox" id="bmIaNewsletter" class="bm-ia-checkbox" />
              <span>${window.SVS_I18N ? SVS_I18N.t('consent_newsletter') : m.newsletter_text}</span>
            </label>
          </div>
          <div id="bmIaRegErr" class="bm-ia-error"></div>
          <button type="submit" class="bm-confirm-btn" id="bmIaRegBtn">${m.reg_btn}</button>
        </form>
        </div>

        <div class="svs-ec-footer" id="bmEcFooter"></div>

        <a class="bm-wa-btn" href="https://wa.me/35795642888" target="_blank" rel="noopener" style="margin-top:12px">
          <svg width="16" height="16" viewBox="0 0 24 24" fill="currentColor"><path d="M17.472 14.382c-.297-.149-1.758-.867-2.03-.967-.273-.099-.471-.148-.67.15-.197.297-.767.966-.94 1.164-.173.199-.347.223-.644.075-.297-.15-1.255-.463-2.39-1.475-.883-.788-1.48-1.761-1.653-2.059-.173-.297-.018-.458.13-.606.134-.133.298-.347.446-.52.149-.174.198-.298.298-.497.099-.198.05-.371-.025-.52-.075-.149-.669-1.612-.916-2.207-.242-.579-.487-.5-.669-.51-.173-.008-.371-.01-.57-.01-.198 0-.52.074-.792.372-.272.297-1.04 1.016-1.04 2.479 0 1.462 1.065 2.875 1.213 3.074.149.198 2.096 3.2 5.077 4.487.709.306 1.262.489 1.694.625.712.227 1.36.195 1.871.118.571-.085 1.758-.719 2.006-1.413.248-.694.248-1.289.173-1.413-.074-.124-.272-.198-.57-.347m-5.421 7.403h-.004a9.87 9.87 0 0 1-5.031-1.378l-.361-.214-3.741.982.998-3.648-.235-.374a9.86 9.86 0 0 1-1.51-5.26c.001-5.45 4.436-9.884 9.888-9.884 2.64 0 5.122 1.03 6.988 2.898a9.825 9.825 0 0 1 2.893 6.994c-.003 5.45-4.437 9.884-9.885 9.884m8.413-18.297A11.815 11.815 0 0 0 12.05 0C5.495 0 .16 5.335.157 11.892c0 2.096.547 4.142 1.588 5.945L.057 24l6.305-1.654a11.882 11.882 0 0 0 5.683 1.448h.005c6.554 0 11.89-5.335 11.893-11.893a11.821 11.821 0 0 0-3.48-8.413Z"/></svg>
          ${m.wa}
        </a>
      </div>`;

    _mountGoogleButton();
    _mountEmailCode();
  }

  function _mountEmailCode() {
    const host = document.getElementById('bmEcHost');
    if (!host) return;
    const divider = document.getElementById('bmEcDivider');
    const pwArea = document.getElementById('bmPwArea');
    const google = ['bmGoogleSlot', 'bmGoogleFallback', 'bmGoogleErr'].map(id => document.getElementById(id));
    if (!window.SVSEmailLogin) {           // widget not loaded: the old forms as before
      host.remove(); if (divider) divider.remove();
      return;
    }
    SVSEmailLogin.mount(host, {
      cls: { field: 'bm-ia-field', label: 'bm-ia-label', input: 'bm-ia-input', button: 'bm-confirm-btn', error: 'bm-ia-error' },
      footer: document.getElementById('bmEcFooter'),
      onModeChange(mode) {
        if (pwArea) pwArea.hidden = mode !== 'password';
        if (divider) divider.hidden = mode !== 'code';
        google.forEach(el => { if (el) el.classList.toggle('bm-ia-hidden', mode === 'forgot' || mode === 'profile'); });
      },
      onSuccess(token, client) { _bmOnAuthSuccess(token, client); },
    });
  }

  // The Google client id lives in the page markup so it stays in one place;
  // the production value is kept here only as a safety net.
  function _googleClientId() {
    const el = document.getElementById('svsGoogleConfig') || document.getElementById('g_id_onload');
    return (el && el.getAttribute('data-client_id'))
      || '201608741686-96ngo0j9vg3190g6satnoaj7e452km4j.apps.googleusercontent.com';
  }

  function _savePendingBooking() {
    try {
      if (_selectedService && _selectedDate && _selectedSlot) {
        localStorage.setItem('svs_pending_booking', JSON.stringify({
          service_id: _selectedService, date: _selectedDate, time: _selectedSlot
        }));
      }
    } catch (_) {}
  }

  // Render a genuine Google Identity Services button inside the booking modal.
  // This has to be rendered by Google itself: the button Google puts on the page
  // lives in a cross-origin iframe, so it can never be clicked from our code.
  let _gidReady = false;
  let _needInit = false;

  function _mountGoogleButton() {
    const slot = document.getElementById('bmGoogleSlot');
    if (!slot) return;

    // Remember the chosen class and time so the booking resumes after Google returns.
    _savePendingBooking();

    // Prefer the popup-free redirect flow wherever it is available: the popup
    // window Google opens otherwise is blocked by default in Safari on iPhone
    // and by several Android browsers, and the failure is invisible.
    if (typeof svsGoogleRedirectReady === 'function') {
      svsGoogleRedirectReady().then(useRedirect => {
        const live = document.getElementById('bmGoogleSlot');
        if (!live) return;
        if (useRedirect) {
          live.innerHTML = svsGoogleButtonHtml(svsGoogleButtonLabel());
          return;
        }
        _mountGsiButton();
      });
      return;
    }
    _mountGsiButton();
  }

  // Google's own button, rendered by Google inside a cross-origin iframe.
  function _mountGsiButton() {
    const slot     = document.getElementById('bmGoogleSlot');
    const fallback = document.getElementById('bmGoogleFallback');
    if (!slot) return;

    let waited = 0;
    const STEP = 150, LIMIT = 8000;

    const tick = () => {
      // The slot is replaced whenever the modal re-renders — stop if it is gone.
      if (!document.getElementById('bmGoogleSlot')) return;

      const gid = window.google && window.google.accounts && window.google.accounts.id;
      if (gid) {
        try {
          // auth-modal.js owns the single Google initialisation (it attaches the
          // error_callback that surfaces blocked-popup failures). Fall back to a
          // local initialisation only if that helper is unavailable.
          if (!_gidReady) {
            if (typeof window.svsInitGoogle === 'function') {
              window.svsInitGoogle();
            } else if (_needInit || !document.getElementById('g_id_onload')) {
              gid.initialize({
                client_id: _googleClientId(),
                callback: (response) => {
                  if (typeof window.handleGoogleSignIn === 'function') {
                    window.handleGoogleSignIn(response);
                  }
                }
              });
            }
            _gidReady = true;
          }
          gid.renderButton(slot, {
            type: 'standard',
            theme: 'outline',
            size: 'large',
            text: 'continue_with',
            shape: 'rectangular',
            logo_alignment: 'left',
            width: Math.min(Math.max(slot.offsetWidth || 320, 200), 400),
            // Ask Google to label its own button in the visitor's language.
            locale: document.documentElement.getAttribute('lang')
              || document.documentElement.lang || 'en'
          });
          return;
        } catch (_) {
          // Retry on the next tick, this time initialising explicitly.
          _needInit  = true;
          _gidReady  = false;
        }
      }

      waited += STEP;
      if (waited < LIMIT) { setTimeout(tick, STEP); return; }

      // Google's script never arrived (blocked by an extension, offline, etc.).
      if (fallback) fallback.hidden = false;
    };

    tick();
  }

  function _switchAuthTab(tab) {
    const loginForm = document.getElementById('bmIaLoginForm');
    const regForm   = document.getElementById('bmIaRegForm');
    const tabLogin  = document.getElementById('bmIaTabLogin');
    const tabReg    = document.getElementById('bmIaTabReg');
    if (!loginForm) return;
    const ff = document.getElementById('bmIaForgotForm'); if (ff) ff.classList.add('bm-ia-hidden');
    const ttl = document.querySelector('#bookingModalBody .bm-auth-title');
    if (ttl) ttl.textContent = tab === 'login' ? _k('bm_login_title') : (_lang() === 'ru' ? 'Создать аккаунт' : _lang() === 'el' ? 'Δημιουργία λογαριασμού' : 'Create account');
    if (tab === 'login') {
      loginForm.classList.remove('bm-ia-hidden');
      regForm.classList.add('bm-ia-hidden');
      tabLogin.classList.add('bm-ia-tab-active');
      tabReg.classList.remove('bm-ia-tab-active');
    } else {
      loginForm.classList.add('bm-ia-hidden');
      regForm.classList.remove('bm-ia-hidden');
      tabLogin.classList.remove('bm-ia-tab-active');
      tabReg.classList.add('bm-ia-tab-active');
    }
  }

  function _showForgot(show) {
    const lf = document.getElementById('bmIaLoginForm');
    const ff = document.getElementById('bmIaForgotForm');
    if (!lf || !ff) return;
    lf.classList.toggle('bm-ia-hidden', !!show);
    ff.classList.toggle('bm-ia-hidden', !show);
    if (show) {
      const le = document.getElementById('bmIaEmail'), fe = document.getElementById('bmIaForgotEmail');
      if (le && fe && le.value && !fe.value) fe.value = le.value;
      if (fe) fe.focus();
    }
  }

  async function _bmForgot() {
    const email = document.getElementById('bmIaForgotEmail')?.value.trim();
    const btn = document.getElementById('bmIaForgotBtn');
    const msg = document.getElementById('bmIaForgotMsg');
    if (!email) { if (msg) { msg.classList.remove('bm-ia-ok'); msg.textContent = _k('bm_forgot_need_email'); } return; }
    if (btn) { btn.disabled = true; btn.textContent = '...'; }
    try {
      const res = await fetch(`${API_BASE}/api/auth/forgot-password`, {
        method: 'POST', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email })
      });
      if (!res.ok) throw new Error('forgot failed');
      if (msg) { msg.classList.add('bm-ia-ok'); msg.textContent = _k('bm_forgot_sent'); }
    } catch (_) {
      if (msg) { msg.classList.remove('bm-ia-ok'); msg.textContent = _k('bm_forgot_fail'); }
    }
    if (btn) { btn.disabled = false; btn.textContent = _k('bm_forgot_btn'); }
  }

  async function _bmLogin() {
    const email = document.getElementById('bmIaEmail')?.value.trim();
    const pw    = document.getElementById('bmIaPassword')?.value;
    const btn   = document.getElementById('bmIaLoginBtn');
    const errEl = document.getElementById('bmIaLoginErr');
    if (!email || !pw) { if(errEl) errEl.textContent = _s('enter_email_pw'); return; }
    if (btn) { btn.disabled = true; btn.textContent = '...'; }
    if (errEl) errEl.textContent = '';
    try {
      const res  = await fetch(`${API_BASE}/api/auth/login`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email, password: pw })
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Login failed');
      _bmOnAuthSuccess(data.token, data.client);
    } catch(err) {
      // The API answers in English only — show it as-is on the English site,
      // a translated equivalent otherwise.
      if (errEl) errEl.textContent = (_lang() === 'en' && err.message) ? err.message : _s('login_failed');
      if (btn) { btn.disabled = false; btn.textContent = _s('login_btn'); }
    }
  }

  async function _bmRegister() {
    const name       = document.getElementById('bmIaName')?.value.trim();
    const email      = document.getElementById('bmIaRegEmail')?.value.trim();
    const phone      = document.getElementById('bmIaPhone')?.value.trim();
    const pw         = document.getElementById('bmIaRegPassword')?.value;
    const termsEl    = document.getElementById('bmIaTerms');
    const newsletterEl = document.getElementById('bmIaNewsletter');
    const btn        = document.getElementById('bmIaRegBtn');
    const errEl      = document.getElementById('bmIaRegErr');

    const vErr = window.SVS_REG ? SVS_REG.validate({ name, email, phone, password: pw }) : ((!name || !email || !phone || !pw) ? _s('fill_all') : '');
    if (vErr) { if (errEl) errEl.textContent = vErr; return; }
    if (!termsEl || !termsEl.checked) {
      if(errEl) errEl.textContent = (window.SVS_I18N && SVS_I18N.t('err_terms_required') !== 'err_terms_required' && SVS_I18N.t('err_terms_required')) || _s('terms_required');
      return;
    }

    const newsletter_consent = newsletterEl ? newsletterEl.checked : false;

    if (btn) { btn.disabled = true; btn.textContent = '...'; }
    if (errEl) errEl.textContent = '';
    try {
      const res  = await fetch(`${API_BASE}/api/auth/register`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          name, email, phone, password: pw, newsletter_consent, terms_accepted: true,
          consent_timestamp: new Date().toISOString(),
          consent_version: (window.SVS_LEGAL_VERSION || '2026-05-24'),
          consent_locale: (document.documentElement.lang || 'en')
        })
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw Object.assign(new Error(data.error || 'Registration failed'), { api: data });
      _bmOnAuthSuccess(data.token, data.client);
    } catch(err) {
      if (errEl) errEl.textContent = window.SVS_REG ? SVS_REG.serverError(err.api, !err.api) : err.message;
      if (btn) { btn.disabled = false; btn.textContent = (window.SVS_I18N && SVS_I18N.t('acc_btn_register') !== 'acc_btn_register' ? SVS_I18N.t('acc_btn_register') : _s('reg_btn')); }
    }
  }

  async function _bmGoogleSignIn() {
    // Trigger Google OAuth — reuse existing GSI flow via auth-modal callback
    // Save pending booking first, then open Google via hidden GSI button if available
    try {
      if (_selectedService && _selectedDate && _selectedSlot) {
        localStorage.setItem('svs_pending_booking', JSON.stringify({
          service_id: _selectedService, date: _selectedDate, time: _selectedSlot
        }));
      }
    } catch(_) {}
    // Try to click the hidden Google button from authModal GSI if it exists
    const gsiBtn = document.querySelector('.g_id_signin div[role="button"]');
    if (gsiBtn) { gsiBtn.click(); return; }
    // Fallback: open authModal on Google tab
    if (typeof AuthModal !== 'undefined') AuthModal.open('login');
  }

  async function _bmOnAuthSuccess(token, client) {
    try { window['local'+'Storage'].setItem('svs_token', token); } catch(_) {}
    // Update header button
    if (typeof _updateHeaderBtn === 'function') {
      const firstName = (client?.name || '').split(' ')[0] || _s('user');
      _updateHeaderBtn(firstName, true);
    }
    // Clear pending booking from storage (we already have state)
    try { localStorage.removeItem('svs_pending_booking'); } catch(_) {}
    // Go straight to confirm
    if (_selectedService && _selectedDate && _selectedSlot) {
      if (!_services) {
        try {
          const res = await fetch(`${API_BASE}/api/booking/services`, {
            headers: { 'Authorization': `Bearer ${token}` }
          });
          const d = await res.json();
          _services = d.services || [];
        } catch(_) { _services = []; }
      }
      _renderStep('confirm');
    } else if (_selectedService) {
      _renderStep('schedule');
    } else {
      _renderStep('services');
    }
  }

  // Re-render the current screen in the new language without losing state.
  function _rerender() {
    _applyChromeLabels();
    if (_step === 'auth') {
      const regVisible = !!document.getElementById('bmIaRegForm')
        && !document.getElementById('bmIaRegForm').classList.contains('bm-ia-hidden');
      _renderAuthGate(regVisible ? 'register' : 'login');
      return;
    }
    if (_step === 'schedule') {
      const body = _el('bookingModalBody');
      if (body) { _step = 'schedule'; _renderSchedule(body); }
      return;
    }
    if (_step) _renderStep(_step);
  }

  // ── Helpers ───────────────────────────────────────────────────
  function _getToken() {
    try { return window['local'+'Storage'].getItem('svs_token'); } catch { return null; }
  }

  // Фото из SimplyBook — через Netlify Image CDN (svsImgCdn в i18n.js), с откатом на исходный адрес.
  function _sbImg(url, w, h) {
    return (typeof window.svsImgCdn === 'function') ? window.svsImgCdn(url, w, h) : url;
  }

  function _esc(str) {
    return String(str)
      .replace(/&/g,'&amp;')
      .replace(/</g,'&lt;')
      .replace(/>/g,'&gt;')
      .replace(/"/g,'&quot;');
  }

  // Called by auth-modal after successful login/register
  async function resumePendingBooking() {
    try {
      const raw = localStorage.getItem('svs_pending_booking');
      if (!raw) return false;
      const pending = JSON.parse(raw);
      localStorage.removeItem('svs_pending_booking');
      if (pending.service_id && pending.date && pending.time) {
        _selectedService = pending.service_id;
        _selectedDate    = pending.date;
        _selectedSlot    = pending.time;
        // Show modal and bind close/backdrop/ESC handlers
    _bindModalChrome();
    if (_modal) _modal.hidden = false;
    document.body.style.overflow = 'hidden';
        // If services not loaded yet, load them first then show confirm
        if (!_services) {
          try {
            const token = _getToken();
            const res = await fetch(`${API_BASE}/api/booking/services`, {
              headers: token ? { 'Authorization': `Bearer ${token}` } : {}
            });
            const data = await res.json();
            _services = data.services || [];
          } catch(e) { _services = []; }
        }
        _renderStep('confirm');
        return true;
      }
    } catch (_) {}
    return false;
  }

  return { open, close, resumePendingBooking, _pickService, _filterServices, _pickDate, _pickSlot, _prevMonth, _nextMonth, _retryLoadSlots, _jumpToFirstAvailable, _pickListSlot, _moreDates, _toggleView, _toggleDesc, _goBack, _goToServices, _goToSchedule, _goToScheduleOrServices, _goToConfirm, _submitBooking, _switchAuthTab, _bmLogin, _bmRegister, _bmGoogleSignIn, _showForgot, _bmForgot, _downloadIcs, _focusLogin,
           _savePendingForRedirect: _savePendingBooking, _rerender };
})();

// Re-draw the open booking window when the visitor switches language, so
// labels never stay in the previous language. Selections are kept.
window.addEventListener('svs:langchange', () => {
  const m = document.getElementById('bookingModal');
  if (m && !m.hidden && typeof BookingModal._rerender === 'function') BookingModal._rerender();
});

// Expose as ClassModal alias for backward compatibility
window.ClassModal = { open: (serviceId, date, time) => BookingModal.open(serviceId, date || null, time || null) };

// The booking service is hosted on a plan that puts the server to sleep after a
// period of inactivity, and waking it takes about half a minute. Sending one
// cheap request as soon as a page that can start a booking has loaded means the
// server is usually awake by the time somebody actually taps BOOK.
(function warmBookingService() {
  const ping = () => {
    try {
      fetch('https://soul-vibe-api.onrender.com/api/version', {
        method: 'GET', mode: 'cors', cache: 'no-store', keepalive: true
      }).catch(() => {});
    } catch (_) {}
  };
  if (document.readyState === 'complete') setTimeout(ping, 400);
  else window.addEventListener('load', () => setTimeout(ping, 400), { once: true });
})();

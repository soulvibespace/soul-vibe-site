#!/usr/bin/env python3
"""Генератор статических русских страниц dist/ru/*.html для SEO и AI-поиска (GEO).

Запускается из build.sh после meta.py, seo.py, pwa.py и assetver.py (до pwa.py --stamp):
  python3 tools/ru_pages.py dist [--base URL]
  python3 tools/ru_pages.py --check dist [--base URL]

Каждая публичная страница получает полноценную русскоязычную копию по адресу /ru/...:
- <html lang="ru">, русские коммерческие <title>, <meta name="description">, OG/Twitter и JSON-LD
- Взаимные hreflang (en, ru, x-default)
- Предзаполненные русские тексты из SVS_TRANSLATIONS.ru (i18n.js + i18n-about.js + i18n-legal.js)
- Корневые пути (/images/..., /style.css?v=..., /app.js?v=...) для корректной работы из /ru/
"""
import html as html_lib
import json
import os
import re
import subprocess
import sys

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import meta   # noqa: E402
import prices # noqa: E402
import seo    # noqa: E402

PUBLIC_PAGES = [
    'index.html',
    'classes.html',
    'beginners.html',
    'yin.html',
    'schedule.html',
    'pricing.html',
    'vibes.html',
    'gift-certificates.html',
    'rental.html',
    'about.html',
    'reviews.html',
    'contact.html',
    'terms.html',
    'privacy.html',
]

RU_META = {
    'index.html': (
        'Йога-студия в Лимассоле — ежедневные занятия, звукотерапия и VIBES | Soul Vibe Space',
        'Студия йоги и велнеса Soul Vibe Space в центре Лимассола (50 Agias Zonis). 16+ направлений: хатха, аэройога, кундалини, виньяса, цигун, звукотерапия. Занятия на RU и EN, коврики бесплатно, рейтинг 5.0.',
    ),
    'classes.html': (
        'Йога, аэройога, звукотерапия и танцы в Лимассоле — 16+ направлений | Soul Vibe Space',
        'Все регулярные занятия студии Soul Vibe Space в Лимассоле: хатха, аэройога, гамаки, кундалини, виньяса, инь-йога, йога для беременных, цигун, sound healing и Ecstatic Dance. RU и EN.',
    ),
    'beginners.html': (
        'Йога для начинающих в Лимассоле | Soul Vibe Space',
        'Впервые на йоге? Мягкие занятия на русском и английском в центре Лимассола. Коврики и всё нужное есть в студии. Стартер пак от %%SP1.price%%, запись онлайн.',
    ),
    'yin.html': (
        'Инь-йога в Лимассоле | Soul Vibe Space',
        'Инь-йога в центре Лимассола: мягкие позы с опорой, чтобы снять напряжение и успокоить ум. Занятия на русском и английском, подходят новичкам, коврики есть в студии. Запись онлайн.',
    ),
    'schedule.html': (
        'Расписание йоги в Лимассоле — онлайн-запись на занятия | Soul Vibe Space',
        'Живое расписание занятий на каждый день с 8:00 до 22:00 в центре Лимассола. Выберите практику и запишитесь онлайн в пару кликов, бесплатная отмена в личном кабинете.',
    ),
    'pricing.html': (
        'Цены на йогу в Лимассоле — абонементы и Стартер пак от %%SP1.price%% | Soul Vibe Space',
        'Прозрачные цены в Soul Vibe Space: разовое занятие %%dropin%%, Стартер пак для новичков (%%SP1.price%%–%%SP4.price%%) и абонементы на %%MP4.classes%%–%%MP20.classes%% занятий со сроком от первого посещения.',
    ),
    'vibes.html': (
        'VIBES — баланс практики, абонементы и заморозка | Soul Vibe Space Лимассол',
        'Как работает баланс VIBES в студии Soul Vibe Space: 1 занятие = %%class%% VIBES (списывается на занятии), VIBES в подарок к абонементам и заморозка до %%freeze%% дней.',
    ),
    'gift-certificates.html': (
        'Подарочные сертификаты на йогу в Лимассоле (€20–€240, срок 1 год) | Soul Vibe Space',
        'Купите подарочный сертификат Soul Vibe Space онлайн (€20–€240) на йогу, аэройогу и звукотерапию в Лимассоле. Электронный на email или печатный в студии, действует 1 год.',
    ),
    'rental.html': (
        'Аренда зала для йоги, мероприятий и коворкинг в Лимассоле (от €30/ч) | Soul Vibe Space',
        'Аренда светлых залов 35 м² (€30/ч), зала 100 м² (€50/ч) или всей двухэтажной студии 170 м² (€100/ч, до 50 гостей) в центре Лимассола. Для практик, воркшопов, съёмок и коворкинга.',
    ),
    'about.html': (
        'О студии Soul Vibe Space в Лимассоле — преподаватели и пространство 170 м²',
        'Познакомьтесь с основательницей, преподавателями и двухэтажным пространством Soul Vibe Space в Лимассоле (50 Agias Zonis), а также летней площадкой Rancho Meadow Paradise.',
    ),
    'reviews.html': (
        'Отзывы о студии йоги Soul Vibe Space в Лимассоле (рейтинг 5.0)',
        'Реальные отзывы гостей студии Soul Vibe Space в Лимассоле из SimplyBook и Google — средняя оценка 5.0. Узнайте о преподавателях, атмосфере и практиках.',
    ),
    'contact.html': (
        'Контакты, адрес в Лимассоле и частые вопросы (FAQ) | Soul Vibe Space',
        'Адрес Soul Vibe Space: 50 Agias Zonis, Лимассол 3090, Кипр. Ежедневно 8:00–22:00, WhatsApp +357 95 642 888. Карта проезда и ответы на 9 частых вопросов.',
    ),
    'terms.html': (
        'Условия использования и правила студии | Soul Vibe Space Лимассол',
        'Правила посещения, записи, отмены, абонементов VIBES, подарочных сертификатов и аренды залов в студии Soul Vibe Space (Лимассол, Кипр).',
    ),
    'privacy.html': (
        'Политика конфиденциальности | Soul Vibe Space Лимассол',
        'Как Soul Vibe Space LTD обрабатывает и защищает персональные данные клиентов в соответствии с GDPR (Кипр, ЕС).',
    ),
}

REL_ATTR_RE = re.compile(
    r'(\b(?:src|href)=")(?!https?://|/|#|mailto:|tel:|data:|javascript:|\$\{__svsRel)([^"]+)(")',
    re.I,
)
SRCSET_RE = re.compile(r'(\bsrcset=")([^"]+)(")', re.I)
DATA_I18N_RE = re.compile(
    r'(<(?P<tag>h[1-6]|p|span|a|button|li|label|option|dt|dd|th|td|div|strong|em|small)\b[^>]*\bdata-i18n="(?P<key>[A-Za-z0-9_.-]+)"[^>]*>)(?P<body>.*?)(</(?P=tag)>)',
    re.S,
)
# alt у картинок: <img ... data-i18n-alt="key" ... alt="..."> (атрибут data-i18n-alt должен идти до alt)
ALT_RE = re.compile(
    r'(<img\b[^>]*\bdata-i18n-alt="([A-Za-z0-9_.-]+)"[^>]*\balt=")([^"]*)(")',
    re.I,
)
PLACEHOLDER_RE = re.compile(
    r'(<(?:input|textarea)\b[^>]*\bdata-i18n-placeholder="([A-Za-z0-9_.-]+)"[^>]*\bplaceholder=")([^"]*)(")',
    re.I,
)


def load_ru_translations():
    """Извлекает полный раскрытый словарь SVS_TRANSLATIONS.ru через Node.js."""
    js = r"""
const fs = require('fs');
const vm = require('vm');
const path = require('path');
const root = process.argv[1];
const sandbox = {
  window: {},
  addEventListener: () => {},
  dispatchEvent: () => {},
  history: { replaceState: () => {} },
  document: {
    cookie: '',
    documentElement: { lang: 'ru' },
    querySelector: () => null,
    querySelectorAll: () => [],
    createElement: () => ({}),
    head: { appendChild: () => {} },
    addEventListener: () => {},
    readyState: 'loading',
  },
  navigator: { language: 'ru' },
  localStorage: { getItem: () => null, setItem: () => {} },
  sessionStorage: { getItem: () => null, setItem: () => {} },
  location: { search: '', pathname: '/ru/' },
  URLSearchParams,
  CustomEvent: function() {},
  console: { log: () => {}, warn: () => {}, error: () => {} },
};
sandbox.window = sandbox;
sandbox.globalThis = sandbox;
vm.createContext(sandbox);
for (const f of ['i18n.js', 'i18n-about.js', 'i18n-legal.js']) {
  const p = path.join(root, f);
  if (fs.existsSync(p)) {
    vm.runInContext(fs.readFileSync(p, 'utf8'), sandbox, { filename: f });
  }
}
const out = vm.runInContext(`(() => {
  const res = {};
  const ru = (typeof SVS_TRANSLATIONS !== 'undefined' && SVS_TRANSLATIONS.ru) || {};
  for (const [k, v] of Object.entries(ru)) {
    if (typeof v !== 'string') continue;
    let val = v;
    if (typeof svsExpandTerms === 'function') val = svsExpandTerms(val, 'ru');
    if (typeof svsExpandPrices === 'function') val = svsExpandPrices(val, 'ru');
    res[k] = val;
  }
  return res;
})()`, sandbox);
process.stdout.write(JSON.stringify(out));
"""
    res = subprocess.run(['node', '-e', js, ROOT], capture_output=True, text=True, check=True, timeout=20)
    return json.loads(res.stdout)


# Template expressions in JS (src="${expr}") are resolved at runtime: values from the API are
# absolute URLs (SimplyBook photos) and must stay as they are, while local data paths
# ("images/…") need a leading slash on /ru/ pages. __svsRel decides in the browser.
TPL_ATTR_RE = re.compile(r'(\b(?:src|href)=")\$\{([^{}"`]+)\}(")', re.I)
REL_HELPER = ('<script>function __svsRel(v){v=v==null?"":String(v);'
              'return !v||/^(https?:|\\/|#|data:|mailto:|tel:|javascript:)/i.test(v)?v:"/"+v}</script>')


def fix_relative_paths(src):
    had_tpl = bool(TPL_ATTR_RE.search(src))
    src = TPL_ATTR_RE.sub(lambda m: m.group(1) + '${__svsRel(' + m.group(2) + ')}' + m.group(3), src)
    if had_tpl and '__svsRel(v)' not in src:
        src = src.replace('<head>', '<head>' + REL_HELPER, 1) if '<head>' in src else REL_HELPER + src
    src = REL_ATTR_RE.sub(r'\1/\2\3', src)
    def fix_srcset(m):
        parts = []
        for item in m.group(2).split(','):
            s = item.strip()
            if s and not re.match(r'^(https?://|/|data:)', s, re.I):
                s = '/' + s
            parts.append(s)
        return m.group(1) + ', '.join(parts) + m.group(3)
    return SRCSET_RE.sub(fix_srcset, src)


def apply_ru_i18n(src, ru_dict):
    def repl(m):
        key = m.group('key')
        tag = m.group('tag')
        body = m.group('body')
        val = ru_dict.get(key)
        if not val:
            return m.group(0)
        # Do not replace containers that have nested block tags unless it's a known rich HTML key (e.g. faq_a*, *_html)
        if f'<{tag}' in body:
            return m.group(0)
        if '<' in body and '<' not in val and 'data-i18n' in body:
            return m.group(0)
        return m.group(1) + val + m.group(5)
    src = DATA_I18N_RE.sub(repl, src)
    def repl_ph(m):
        val = ru_dict.get(m.group(2))
        if not val:
            return m.group(0)
        return m.group(1) + html_lib.escape(val, quote=True) + m.group(4)
    src = PLACEHOLDER_RE.sub(repl_ph, src)
    src = ALT_RE.sub(repl_ph, src)
    return src


def update_ru_head_and_ld(fname, src, base, ru_title, ru_desc):
    ru_url = base + meta.ru_page_path(fname)
    en_url = base + meta.page_path(fname)
    t_esc = html_lib.escape(ru_title, quote=True)
    d_esc = html_lib.escape(ru_desc, quote=True)

    src = re.sub(r'<html\s+lang="[^"]*"', '<html lang="ru"', src, count=1)
    src = re.sub(r'(<title[^>]*>).*?(</title>)', r'\g<1>' + html_lib.escape(ru_title) + r'\2', src, count=1, flags=re.S)
    src = re.sub(r'(<meta\s+name="description"\s+content=")[^"]*(")', r'\g<1>' + d_esc + r'\2', src, count=1)
    src = re.sub(r'(<meta\s+property="og:title"\s+content=")[^"]*(")', r'\g<1>' + t_esc + r'\2', src)
    src = re.sub(r'(<meta\s+property="og:description"\s+content=")[^"]*(")', r'\g<1>' + d_esc + r'\2', src)
    src = re.sub(r'(<meta\s+property="og:url"\s+content=")[^"]*(")', r'\g<1>' + ru_url + r'\2', src)
    src = src.replace('<meta property="og:locale" content="en_US" />', '<meta property="og:locale" content="ru_RU" />')
    src = src.replace('<meta property="og:locale:alternate" content="ru_RU" />', '<meta property="og:locale:alternate" content="en_US" />')
    src = re.sub(r'(<meta\s+name="twitter:title"\s+content=")[^"]*(")', r'\g<1>' + t_esc + r'\2', src)
    src = re.sub(r'(<meta\s+name="twitter:description"\s+content=")[^"]*(")', r'\g<1>' + d_esc + r'\2', src)
    if meta.CANONICAL:
        src = re.sub(r'(<link\s+rel="canonical"\s+href=")[^"]*(")', r'\g<1>' + ru_url + r'\2', src)

    # Update JSON-LD graph for Russian page (inLanguage: ru, ru URL, ru title/desc, ru FAQPage)
    faq_ru = seo.faq_items(src)
    def fix_ld(m):
        try:
            data = json.loads(m.group(2))
        except ValueError:
            return m.group(0)
        if '@graph' in data and isinstance(data['@graph'], list):
            for node in data['@graph']:
                ntype = node.get('@type')
                if ntype == 'WebSite':
                    node['inLanguage'] = 'ru'
                elif ntype == 'WebPage' or (isinstance(ntype, list) and 'WebPage' in ntype):
                    node['@id'] = ru_url + '#webpage'
                    node['url'] = ru_url
                    node['name'] = ru_title
                    node['description'] = ru_desc
                    node['inLanguage'] = 'ru'
                    if faq_ru and isinstance(ntype, list) and 'FAQPage' in ntype:
                        node['mainEntity'] = [
                            {'@type': 'Question', 'name': q, 'acceptedAnswer': {'@type': 'Answer', 'text': a}}
                            for q, a in faq_ru
                        ]
            body = json.dumps(data, ensure_ascii=False, indent=2).replace('</', '<\\/')
            return m.group(1) + '\n' + body + '\n  ' + m.group(3)
        return m.group(0)

    src = seo.LD_RE.sub(fix_ld, src)
    return src


def generate(d, base):
    ru_dir = os.path.join(d, 'ru')
    os.makedirs(ru_dir, exist_ok=True)
    ru_dict = load_ru_translations()
    price_vals = prices.values(prices.load())
    count = 0
    for fname in PUBLIC_PAGES:
        src_path = os.path.join(d, fname)
        if not os.path.exists(src_path):
            continue
        src = open(src_path, encoding='utf-8').read()
        raw_title, raw_desc = RU_META[fname]
        ru_title = prices.TOKEN.sub(lambda m: price_vals.get(m.group(1), m.group(0)), raw_title)
        ru_desc = prices.TOKEN.sub(lambda m: price_vals.get(m.group(1), m.group(0)), raw_desc)
        out = fix_relative_paths(src)
        out = apply_ru_i18n(out, ru_dict)
        out = update_ru_head_and_ld(fname, out, base, ru_title, ru_desc)
        open(os.path.join(ru_dir, fname), 'w', encoding='utf-8').write(out)
        count += 1
    print(f'ru_pages: сгенерировано {count} русских страниц в dist/ru/')


def check(d, base):
    ru_dir = os.path.join(d, 'ru')
    bad = []
    for fname in PUBLIC_PAGES:
        p = os.path.join(ru_dir, fname)
        if not os.path.exists(p):
            bad.append(f'нет ru/{fname}')
            continue
        src = open(p, encoding='utf-8').read()
        if '<html lang="ru"' not in src:
            bad.append(f'ru/{fname}: нет lang="ru"')
        if 'hreflang="ru"' not in src or 'hreflang="en"' not in src:
            bad.append(f'ru/{fname}: нет hreflang en/ru')
        if prices.TOKEN.search(src):
            bad.append(f'ru/{fname}: остался нераскрытый токен %%…%%')
        if 'src="images/' in src or 'href="style.css' in src:
            bad.append(f'ru/{fname}: остался относительный путь к ресурсу')
        for m in seo.LD_RE.finditer(src):
            try:
                json.loads(m.group(2))
            except ValueError as e:
                bad.append(f'ru/{fname}: битый JSON-LD ({e})')
    if bad:
        print('ОШИБКА: ru_pages —', *bad, sep='\n  ', file=sys.stderr)
        return 1
    print(f'ru_pages: ок ({len(PUBLIC_PAGES)} стр. в dist/ru/, lang=ru, hreflang, JSON-LD)')
    return 0


def main(argv):
    chk = '--check' in argv
    base = meta.DEFAULT_BASE
    args = []
    it = iter(argv)
    for a in it:
        if a == '--base':
            base = next(it)
        elif not a.startswith('--'):
            args.append(a)
    base = base.rstrip('/')
    d = os.path.abspath(args[0]) if args else os.path.join(ROOT, 'dist')
    if chk:
        return check(d, base)
    generate(d, base)
    return 0


if __name__ == '__main__':
    sys.exit(main(sys.argv[1:]))

#!/usr/bin/env python3
"""SEO-файлы и разметка для поисковиков и AI-поиска — из одного места.

Запускается из build.sh по папке dist/ (после prices.py и meta.py, до assetver.py):

    python3 tools/seo.py dist [--base URL]
    python3 tools/seo.py --check dist      # проверить результат (exit 1 при ошибке)

Что делает:
  * <script type="application/ld+json"> между <!-- schema:start --> … <!-- schema:end -->
    на всех страницах: студия (HealthClub = LocalBusiness) с адресом, телефоном,
    часами, соцсетями и каталогом цен (Class Pass / Starter Pack / разовое) из SVS_PRICES;
    WebSite; WebPage текущей страницы. Адреса — от --base (как в meta.py).
  * старые JSON-LD страниц (about, vibes): адрес DEFAULT_BASE меняется на --base.
  * FAQPage: если на странице есть блок <section id="faq"> с <details class="faq-item">
    (contact.html), вопросы и ответы (EN) попадают в JSON-LD прямо из разметки — разойтись не могут.
  * <meta name="robots" content="noindex"> на служебных страницах (NOINDEX).
  * подключает /analytics.js в <head> всех страниц (GA4 + Consent Mode v2,
    включается только когда в analytics.js указан ID).
  * sitemap.xml (только страницы для поиска, lastmod — дата последнего коммита файла),
    robots.txt (с адресом карты сайта) и llms.txt (токены %%…%% цен раскрываются).

Данные студии меняйте в STUDIO ниже, цены — в SVS_PRICES (i18n.js).
Основной адрес — DEFAULT_BASE в tools/meta.py (https://www.soulvibespace.com) или SITE_URL.
"""
import json
import os
import re
import subprocess
import sys

HERE = os.path.dirname(os.path.abspath(__file__))
ROOT = os.path.dirname(HERE)
sys.path.insert(0, HERE)
import meta  # noqa: E402  (DEFAULT_BASE, page_path, TITLE_RE, DESC_RE)
import prices  # noqa: E402  (load, values)

# Служебные страницы: не в карте сайта, с noindex.
NOINDEX = {'account.html', 'auth-callback.html', 'payment.html', '404.html'}

STUDIO = {
    'name': 'Soul Vibe Space',
    'legalName': 'Soul Vibe Space LTD',
    'description': ('Yoga and wellness studio in Limassol, Cyprus: yoga, meditation, qigong, '
                    'sound healing and Ecstatic Dance. Classes every day, multilingual community (EN, RU, EL).'),
    'telephone': '+35795642888',
    'email': 'soulvibespace@gmail.com',
    'address': {
        '@type': 'PostalAddress',
        'streetAddress': '50 Agias Zonis',
        'addressLocality': 'Limassol',
        'postalCode': '3090',
        'addressCountry': 'CY',
    },
    # Координаты не указываем, пока владелец не подтвердит точку из Google Business Profile:
    # в старом JSON-LD и в карте на /contact они расходятся (33.0464 vs 33.0360).
    'opens': '08:00',
    'closes': '22:00',
    'sameAs': [
        'https://www.instagram.com/soul.vibe.space_cyprus',
        'https://www.tiktok.com/@soul.vibe.space.y',
    ],
    'languages': ['en', 'ru', 'el'],
}

START, END = '<!-- schema:start -->', '<!-- schema:end -->'
SCHEMA_RE = re.compile(r'[ \t]*' + re.escape(START) + r'.*?' + re.escape(END) + r'[ \t]*\n?', re.S)
LD_RE = re.compile(r'(<script type="application/ld\+json">)(.*?)(</script>)', re.S)
ANALYTICS_TAG = '<script src="/analytics.js"></script>'
ROBOTS_META_RE = re.compile(r'<meta\s+name="robots"[^>]*>', re.I)
TEXT_FILES = ('llms.txt', 'llms-full.txt')

CLASS_CATALOG = [
    ('Hatha Yoga', 'Classical Hatha Yoga classes in Limassol for strength, alignment and breath. Suitable for beginners and regular practitioners.'),
    ('Aerial Yoga', 'Aerial hammock yoga classes in Limassol for decompression, flexibility and core stability.'),
    ('Low Hammock Yoga', 'Gentle low-hammock aerial practice focused on deep stretching, spine relief and relaxation.'),
    ('Kundalini Yoga', 'Traditional Kundalini Yoga (KRI school) combining kriyas, pranayama and meditation.'),
    ('Vinyasa Yoga', 'Dynamic Vinyasa flow classes linking breath and movement.'),
    ('Yin Yoga', 'Slow meditative Yin Yoga targeting deep connective tissues and nervous system recovery.'),
    ('Adaptive Holistic Yoga', 'Holistic adaptive yoga tailored to individual mobility and energy levels.'),
    ('Therapy Yoga — Healthy Back', 'Therapeutic yoga for spine health, posture and back tension relief.'),
    ('Prenatal Yoga', 'Safe, gentle yoga for expectant mothers in Limassol.'),
    ('Yoga Flow', 'Fluid movement and breathwork practice building strength and grace.'),
    ('Black Lotus Vinyasa', 'Structured dynamic Vinyasa sequence for energy and endurance.'),
    ('Qigong', 'Traditional Chinese energy practice for vitality, balance and calm (RU/EN/GR).'),
    ('Sound Healing', 'Deep relaxation sessions with singing bowls and live therapeutic sound.'),
    ('Energy Breathing & Meditation', 'Guided breathwork and mindfulness sessions for stress relief and clarity.'),
    ('Ecstatic Dance', 'Freeform sober conscious dance events in Limassol with live DJ sets.'),
    ('Kids Hip-Hop Dance (7–12)', 'Energetic hip-hop dance classes for children aged 7 to 12 in Limassol.'),
]


def load_json_data(rel_path):
    p = os.path.join(ROOT, rel_path)
    if not os.path.exists(p):
        return None
    try:
        return json.load(open(p, encoding='utf-8'))
    except Exception:
        return None

AI_BOTS = ['GPTBot', 'OAI-SearchBot', 'ChatGPT-User', 'PerplexityBot', 'Perplexity-User',
           'ClaudeBot', 'Claude-SearchBot', 'Claude-User', 'Google-Extended', 'Applebot-Extended',
           'Bingbot']


def plan_name(code, p, classes):
    word = 'class' if classes == 1 else 'classes'
    kind = 'Class Pass' if p['kind'] == 'pass' else 'Starter Pack'
    return f'{kind} — {classes} {word}'


def offers(base):
    P = prices.load()
    items = []
    for code, p in P['plans'].items():
        classes = int(p['vibes'] / P['class_vibes'])
        desc = f'{classes} {"class" if classes == 1 else "classes"}, valid {p["days"]} days from the first visit.'
        if p['kind'] == 'starter':
            desc += ' For first-time guests.'
        items.append({
            '@type': 'Offer',
            'name': plan_name(code, p, classes),
            'description': desc,
            'price': p['price'],
            'priceCurrency': 'EUR',
            'url': base + '/pricing',
            'availability': 'https://schema.org/InStock',
            'sku': code,
        })
    items.append({
        '@type': 'Offer', 'name': 'Drop-in class', 'description': 'One class from the regular schedule.',
        'price': P['dropin_eur'], 'priceCurrency': 'EUR', 'url': base + '/pricing',
        'availability': 'https://schema.org/InStock',
    })
    return {'@type': 'OfferCatalog', 'name': 'Class Passes and classes', 'itemListElement': items}


FAQ_SECTION_RE = re.compile(r'<section[^>]*\bid="faq"[^>]*>(.*?)</section>', re.S)
FAQ_ITEM_RE = re.compile(r'<details class="faq-item"[^>]*>\s*<summary><span[^>]*>(.*?)</span>.*?</summary>\s*'
                         r'<div class="faq-a"[^>]*>(.*?)</div>', re.S)


def plain(fragment):
    text = re.sub(r'<[^>]+>', '', fragment)
    return re.sub(r'\s+', ' ', meta.html.unescape(text)).strip()


def faq_items(src):
    """[(вопрос, ответ)] из блока #faq страницы (тексты EN по умолчанию, теги убраны)."""
    m = FAQ_SECTION_RE.search(src)
    if not m:
        return []
    return [(plain(q), plain(a)) for q, a in FAQ_ITEM_RE.findall(m.group(1))]


def graph(fname, src, base):
    studio_id = base + '/#studio'
    url = base + meta.page_path(fname)
    t = meta.TITLE_RE.search(src)
    d = meta.DESC_RE.search(src)
    reviews_data = load_json_data('data/reviews.json') or {}
    rev_meta = reviews_data.get('meta') or {}
    studio = {
        '@type': ['HealthClub', 'LocalBusiness'],
        '@id': studio_id,
        'name': STUDIO['name'],
        'legalName': STUDIO['legalName'],
        'description': STUDIO['description'],
        'url': base + '/',
        'logo': base + '/images/logo.png',
        'image': [base + '/images/hero.webp', base + '/images/studio-entrance.webp'],
        'telephone': STUDIO['telephone'],
        'email': STUDIO['email'],
        'address': STUDIO['address'],
        'areaServed': {'@type': 'City', 'name': 'Limassol', 'addressCountry': 'CY'},
        'openingHoursSpecification': [{
            '@type': 'OpeningHoursSpecification',
            'dayOfWeek': ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday', 'Sunday'],
            'opens': STUDIO['opens'], 'closes': STUDIO['closes'],
        }],
        'amenityFeature': [
            {'@type': 'LocationFeatureSpecification', 'name': 'Yoga mats, blocks, straps, bolsters and blankets included', 'value': True},
            {'@type': 'LocationFeatureSpecification', 'name': 'Co-working lounge area', 'value': True},
            {'@type': 'LocationFeatureSpecification', 'name': 'Two 35 m² air-conditioned practice studios', 'value': True},
            {'@type': 'LocationFeatureSpecification', 'name': '100 m² ground-floor event hall (up to 50 guests)', 'value': True},
        ],
        'priceRange': '€€',
        'currenciesAccepted': 'EUR',
        'knowsLanguage': STUDIO['languages'],
        'sameAs': STUDIO['sameAs'],
        'hasOfferCatalog': offers(base),
    }
    if rev_meta.get('avg_rating') and rev_meta.get('count'):
        studio['aggregateRating'] = {
            '@type': 'AggregateRating',
            'ratingValue': rev_meta['avg_rating'],
            'reviewCount': rev_meta['count'],
            'bestRating': 5,
            'worstRating': 1,
        }
    nodes = [
        studio,
        {'@type': 'WebSite', '@id': base + '/#website', 'url': base + '/', 'name': STUDIO['name'],
         'inLanguage': 'en', 'publisher': {'@id': studio_id}},
        {'@type': 'WebPage', '@id': url + '#webpage', 'url': url,
         'name': meta.html.unescape(t.group(1).strip()) if t else STUDIO['name'],
         'description': meta.html.unescape(d.group(1)) if d else '',
         'inLanguage': 'en', 'isPartOf': {'@id': base + '/#website'}, 'about': {'@id': studio_id}},
    ]
    if fname == 'rental.html':
        rental_data = load_json_data('data/rental.json') or {}
        room_offers = []
        for rm in rental_data.get('rooms') or []:
            rm_name = (rm.get('name') or {}).get('en') or rm.get('key', '')
            rm_desc = (rm.get('desc') or {}).get('en') or ''
            rm_guests = (rm.get('guests') or {}).get('en') or ''
            rm_size = rm.get('size_m2')
            detail = ', '.join(x for x in [f'{rm_size} m²' if rm_size else '', rm_guests, rm_desc] if x)
            room_offers.append({
                '@type': 'Offer',
                'name': f'{rm_name} — hourly rental',
                'description': detail,
                'price': rm.get('price_hour'),
                'priceCurrency': 'EUR',
                'unitText': 'HUR',
                'url': base + '/rental',
                'availability': 'https://schema.org/InStock',
            })
        nodes.append({
            '@type': 'EventVenue',
            '@id': base + '/rental#venue',
            'name': 'Soul Vibe Space — Yoga Studio, Event Space & Coworking in Limassol',
            'description': '170 m² two-floor studio and event venue in central Limassol (50 Agias Zonis): two 35 m² practice halls, 100 m² ground floor for workshops and events up to 50 guests, and a co-working lounge.',
            'url': base + '/rental',
            'address': STUDIO['address'],
            'telephone': STUDIO['telephone'],
            'maximumAttendeeCapacity': 50,
            'floorSize': {'@type': 'QuantitativeValue', 'value': 170, 'unitCode': 'MTK'},
            'hasOfferCatalog': {'@type': 'OfferCatalog', 'name': 'Space & Hall Hourly Rental Rates', 'itemListElement': room_offers},
        })
    elif fname == 'gift-certificates.html':
        nodes.append({
            '@type': 'Product',
            '@id': base + '/gift-certificates#product',
            'name': 'Soul Vibe Space Gift Certificate',
            'description': 'Digital (email) or printed yoga and wellness gift certificate in Limassol, valid for 1 year from purchase for any class from the regular schedule.',
            'brand': {'@type': 'Brand', 'name': STUDIO['name']},
            'image': base + '/images/og-gift.jpg',
            'url': base + '/gift-certificates',
            'offers': {
                '@type': 'AggregateOffer',
                'lowPrice': 20,
                'highPrice': 240,
                'priceCurrency': 'EUR',
                'offerCount': 6,
                'availability': 'https://schema.org/InStock',
                'url': base + '/gift-certificates',
            },
        })
    elif fname == 'classes.html':
        nodes.append({
            '@type': 'ItemList',
            '@id': base + '/classes#list',
            'name': 'Yoga, Movement & Wellness Classes at Soul Vibe Space Limassol',
            'numberOfItems': len(CLASS_CATALOG),
            'itemListElement': [
                {
                    '@type': 'ListItem',
                    'position': idx,
                    'item': {
                        '@type': 'Service',
                        'name': cname,
                        'description': cdesc,
                        'provider': {'@id': studio_id},
                        'areaServed': 'Limassol, Cyprus',
                        'url': base + '/classes',
                    },
                }
                for idx, (cname, cdesc) in enumerate(CLASS_CATALOG, 1)
            ],
        })
    elif fname == 'reviews.html':
        for rev in (reviews_data.get('reviews') or [])[:12]:
            body = (rev.get('text') or {}).get('en') or ''
            if not body:
                continue
            node = {
                '@type': 'Review',
                'itemReviewed': {'@id': studio_id},
                'author': {'@type': 'Person', 'name': rev.get('name') or 'Guest'},
                'reviewRating': {'@type': 'Rating', 'ratingValue': rev.get('rating', 5), 'bestRating': 5, 'worstRating': 1},
                'reviewBody': body,
            }
            if rev.get('date'):
                node['datePublished'] = rev['date']
            nodes.append(node)
    elif fname == 'about.html':
        ins_data = load_json_data('data/instructors.json') or {}
        for ins in ins_data.get('instructors') or []:
            if not ins.get('active', True):
                continue
            iname = (ins.get('name') or {}).get('en') or ''
            if not iname:
                continue
            styles = [s.get('en', '') for s in (ins.get('styles') or []) if isinstance(s, dict) and s.get('en')]
            person = {
                '@type': 'Person',
                'name': iname,
                'jobTitle': (ins.get('title') or {}).get('en') or 'Yoga & Wellness Instructor',
                'worksFor': {'@id': studio_id},
            }
            if styles:
                person['knowsAbout'] = styles
            nodes.append(person)
    faq = faq_items(src)
    if faq:
        page = nodes[2]
        page['@type'] = ['WebPage', 'FAQPage']
        page['mainEntity'] = [{'@type': 'Question', 'name': q,
                               'acceptedAnswer': {'@type': 'Answer', 'text': a}} for q, a in faq]
    return {'@context': 'https://schema.org', '@graph': nodes}


def schema_block(fname, src, base):
    body = json.dumps(graph(fname, src, base), ensure_ascii=False, indent=2).replace('</', '<\\/')
    return ('  ' + START + '\n  <!-- Генерируется tools/seo.py. Не правьте вручную. -->\n'
            '  <script type="application/ld+json">\n' + body + '\n  </script>\n  ' + END + '\n')


def render(fname, src, base):
    src = SCHEMA_RE.sub('', src)
    # Старые JSON-LD страниц: адрес сайта — от --base.
    # Адрес netlify.app, записанный в разметке (about.html), тоже меняется на --base.
    def fix(m):
        body = m.group(2).replace(meta.DEFAULT_BASE, base).replace(meta.NETLIFY_BASE, base)
        return m.group(1) + body + m.group(3)
    src = LD_RE.sub(fix, src)
    if fname in NOINDEX and not ROBOTS_META_RE.search(src):
        src = src.replace('</title>', '</title>\n  <meta name="robots" content="noindex, nofollow" />', 1)
    if ANALYTICS_TAG not in src:
        # Как можно раньше в <head>: Consent Mode должен стоять до любых тегов Google.
        m = re.search(r'<meta charset="[^"]*"\s*/?>\n?', src, re.I)
        pos = m.end() if m else src.index('<head>') + len('<head>')
        src = src[:pos] + '  ' + ANALYTICS_TAG + '\n' + src[pos:]
    if fname not in NOINDEX:
        src = src.replace('</head>', schema_block(fname, src, base) + '</head>', 1)
    return src


def lastmod(fname):
    try:
        out = subprocess.run(['git', '-C', ROOT, 'log', '-1', '--format=%cs', '--', fname],
                             capture_output=True, text=True, timeout=20).stdout.strip()
        return out or None
    except Exception:
        return None


def sitemap(pages, base):
    rows = ['<?xml version="1.0" encoding="UTF-8"?>',
            '<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9"',
            '        xmlns:xhtml="http://www.w3.org/1999/xhtml">']
    for f in pages:
        en_url = f'{base}{meta.page_path(f)}'
        ru_url = f'{base}{meta.ru_page_path(f)}'
        lm = lastmod(f)
        for loc in (en_url, ru_url):
            rows.append('  <url>')
            rows.append(f'    <loc>{loc}</loc>')
            if lm:
                rows.append(f'    <lastmod>{lm}</lastmod>')
            rows.append(f'    <xhtml:link rel="alternate" hreflang="en" href="{en_url}" />')
            rows.append(f'    <xhtml:link rel="alternate" hreflang="ru" href="{ru_url}" />')
            rows.append(f'    <xhtml:link rel="alternate" hreflang="x-default" href="{en_url}" />')
            rows.append('  </url>')
    rows.append('</urlset>')
    return '\n'.join(rows) + '\n'


def robots(base):
    lines = [
        '# Soul Vibe Space — robots.txt (генерируется tools/seo.py)',
        '# Поисковики и AI-поиск приглашены. Служебные страницы закрыты.',
        '# Все адреса, кроме soulvibespace.com и www, закрыты заголовком X-Robots-Tag: noindex',
        '# (netlify/edge-functions/noindex-preview.ts): netlify.app, app.soulvibespace.com и др.',
        '',
    ]
    for bot in AI_BOTS:
        lines += [f'User-agent: {bot}', 'Allow: /', '']
    lines += ['User-agent: *', 'Allow: /',
              # /account, /payment, /auth-callback НЕ закрываем: на них стоит noindex, и робот
              # должен его увидеть (Disallow скрыл бы noindex, а ссылка на /account есть в шапке).
              'Disallow: /admin/',
              '', f'Sitemap: {base}/sitemap.xml', '']
    return '\n'.join(lines)


def expand_text(src, base):
    v = prices.values(prices.load())
    src = prices.TOKEN.sub(lambda m: v.get(m.group(1), m.group(0)), src)
    return src.replace('{{BASE}}', base)


def html_pages(d):
    return sorted(f for f in os.listdir(d) if f.endswith('.html'))


def check(d, base=meta.DEFAULT_BASE):
    bad = []
    for f in html_pages(d):
        src = open(os.path.join(d, f), encoding='utf-8').read()
        for m in LD_RE.finditer(src):
            try:
                json.loads(m.group(2))
            except ValueError as e:
                bad.append(f'{f}: JSON-LD не читается ({e})')
        if ANALYTICS_TAG not in src:
            bad.append(f'{f}: нет {ANALYTICS_TAG}')
        if f in NOINDEX and not ROBOTS_META_RE.search(src):
            bad.append(f'{f}: нет noindex')
        if f not in NOINDEX and START not in src:
            bad.append(f'{f}: нет JSON-LD студии')
        faq = faq_items(src)
        if 'class="faq-item"' in src:
            pages = []
            for m in LD_RE.finditer(src):
                try:
                    pages += [n for n in json.loads(m.group(2)).get('@graph', []) if 'FAQPage' in (n.get('@type') or [])]
                except ValueError:
                    pass
            got = [(x['name'], x['acceptedAnswer']['text']) for p in pages for x in p.get('mainEntity', [])]
            if not faq:
                bad.append(f'{f}: блок #faq без вопросов')
            elif got != faq:
                bad.append(f'{f}: FAQPage в JSON-LD не совпадает с блоком #faq ({len(got)} из {len(faq)})')
            elif any(prices.TOKEN.search(q + a) or '{{' in q + a for q, a in got):
                bad.append(f'{f}: в FAQPage остался токен %%…%% или {{{{…}}}}')
    for name in ('robots.txt', 'sitemap.xml', 'llms.txt', 'llms-full.txt'):
        p = os.path.join(d, name)
        if not os.path.exists(p):
            bad.append(f'нет {name}')
        elif os.path.getsize(p) < 100:
            bad.append(f'{name}: пустой')
        elif prices.TOKEN.search(open(p, encoding='utf-8').read()) or '{{BASE}}' in open(p, encoding='utf-8').read():
            bad.append(f'{name}: остался токен %%…%%')
    if base != meta.NETLIFY_BASE:
        # Сайт собран под другой адрес (SITE_URL): в JSON-LD, OG и canonical не должно остаться netlify.app.
        for f in html_pages(d):
            if meta.NETLIFY_BASE in open(os.path.join(d, f), encoding='utf-8').read():
                bad.append(f'{f}: остался адрес {meta.NETLIFY_BASE} (собрано под {base})')
        for name in ('robots.txt', 'sitemap.xml', 'llms.txt', 'llms-full.txt'):
            p = os.path.join(d, name)
            if os.path.exists(p) and meta.NETLIFY_BASE in open(p, encoding='utf-8').read():
                bad.append(f'{name}: остался адрес {meta.NETLIFY_BASE}')
    if bad:
        print('ОШИБКА: seo —', *bad, sep='\n  ', file=sys.stderr)
        return 1
    print('seo: ок (JSON-LD, noindex, analytics.js, robots.txt, sitemap.xml, llms.txt, llms-full.txt)')
    return 0


def main(argv):
    base = meta.DEFAULT_BASE
    args, it = [], iter(argv)
    for a in it:
        if a == '--base':
            base = next(it)
        elif not a.startswith('--'):
            args.append(a)
    base = base.rstrip('/')
    d = os.path.abspath(args[0]) if args else os.path.join(ROOT, 'dist')
    if '--check' in argv:
        return check(d, base)
    pages = html_pages(d)
    for f in pages:
        p = os.path.join(d, f)
        src = open(p, encoding='utf-8').read()
        out = render(f, src, base)
        if out != src:
            open(p, 'w', encoding='utf-8').write(out)
    open(os.path.join(d, 'sitemap.xml'), 'w', encoding='utf-8').write(
        sitemap([f for f in pages if f not in NOINDEX], base))
    open(os.path.join(d, 'robots.txt'), 'w', encoding='utf-8').write(robots(base))
    for name in TEXT_FILES:
        p = os.path.join(d, name)
        if os.path.exists(p):
            text = expand_text(open(p, encoding='utf-8').read(), base)
            open(p, 'w', encoding='utf-8').write(text)
    print(f'seo: JSON-LD и analytics.js на {len(pages)} стр., sitemap.xml '
          f'({len(pages) - len(NOINDEX & set(pages))} адресов), robots.txt, llms.txt')
    return 0


if __name__ == '__main__':
    sys.exit(main(sys.argv[1:]))

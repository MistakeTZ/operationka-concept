"""Собирает статьи из Дзена и vc.ru в data/blog.json, обложки кладёт в img/blog/ (WebP 720×480).

Запуск: python3 scripts/blog.py (нужен Pillow: pip install pillow).
На GitHub запускается по расписанию, см. .github/workflows/blog.yml.
Если площадка не ответила, её статьи берутся из прошлого blog.json, чтобы блог не опустел.
"""
import hashlib, html, io, json, re, sys, urllib.request
from datetime import datetime, timezone
from pathlib import Path

from PIL import Image

ROOT = Path(__file__).resolve().parent.parent
OUT = ROOT / 'data' / 'blog.json'
IMG = ROOT / 'img' / 'blog'
DZEN = '6a3fa76f57d3aa3e147865af'
VC = 6022355
UA = 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0 Safari/537.36'


def get(url, raw=False):
    req = urllib.request.Request(url, headers={'User-Agent': UA, 'Accept': '*/*' if raw else 'application/json'})
    with urllib.request.urlopen(req, timeout=25) as r:
        data = r.read()
    return data if raw else json.loads(data)


def clean(s):
    s = re.sub(r'<[^>]+>', ' ', str(s or ''))
    return re.sub(r'\s+', ' ', html.unescape(s)).strip()


def cut(s, n=190):
    if len(s) <= n:
        return s
    return s[:s.rfind(' ', 0, n)].rstrip(',.:;—- ') + '…'


def key(t):
    return re.sub(r'[^a-zа-я0-9]+', '', t.lower().replace('ё', 'е'))[:36]


def dzen():
    j = get(f'https://dzen.ru/api/v3/launcher/export?channel_id={DZEN}')
    out = []
    for i in j.get('items') or []:
        if i.get('type') != 'card' or not i.get('title'):
            continue
        tpl = (i.get('common_image') or {}).get('url_template')
        src = tpl.replace('{namespace}', 'zen_doc').replace('{size}', 'scale_720') if tpl else i.get('image')
        out.append({'title': clean(i['title']), 'date': int(i['publication_date']), 'excerpt': cut(clean(i.get('text'))),
                    'src': src, 'dzen': (i.get('share_link') or i.get('link') or '').split('?')[0]})
    return out


def vc():
    j = get(f'https://api.vc.ru/v2.1/timeline?subsitesIds={VC}&sorting=new')
    out = []
    for it in (j.get('result') or {}).get('items') or []:
        d = it.get('data') or {}
        if it.get('type') != 'entry' or not d.get('title'):
            continue
        src, text = None, ''
        for b in d.get('blocks') or []:
            bd = b.get('data') or {}
            first = (bd.get('items') or [None])[0] if isinstance(bd.get('items'), list) else None
            img = (bd.get('image') or {}).get('data') if isinstance(bd.get('image'), dict) else None
            if not img and isinstance(first, dict) and isinstance(first.get('image'), dict):
                img = first['image'].get('data')
            if not src and img and img.get('uuid'):
                src = f"https://leonardo.osnova.io/{img['uuid']}/-/scale_crop/720x480/"
            if not text and b.get('type') == 'text':
                text = clean(bd.get('text'))
        out.append({'title': clean(d['title']), 'date': int(d['date']), 'excerpt': cut(text), 'src': src, 'vc': d.get('url')})
    return out


def cover(src):
    """Скачивает обложку один раз и хранит у себя: так быстрее и не зависит от чужих серверов."""
    if not src:
        return None
    name = hashlib.md5(src.encode()).hexdigest()[:12] + '.webp'
    path = IMG / name
    if not path.exists():
        try:
            im = Image.open(io.BytesIO(get(src, raw=True))).convert('RGB')
            w, h = im.size
            # обрезка по центру до 3:2
            if w / h > 1.5:
                nw = int(h * 1.5); im = im.crop(((w - nw) // 2, 0, (w - nw) // 2 + nw, h))
            else:
                nh = int(w / 1.5); im = im.crop((0, (h - nh) // 2, w, (h - nh) // 2 + nh))
            im = im.resize((720, 480), Image.LANCZOS)
            IMG.mkdir(parents=True, exist_ok=True)
            im.save(path, 'WEBP', quality=78, method=6)
        except Exception as e:
            print('обложка не скачалась:', src, e, file=sys.stderr)
            return None
    return 'img/blog/' + name


old = {'items': []}
if OUT.exists():
    old = json.loads(OUT.read_text())

got = {}
for name, fn in (('dzen', dzen), ('vc', vc)):
    try:
        got[name] = fn()
        print(name, len(got[name]))
    except Exception as e:
        print(name, 'не ответил:', e, file=sys.stderr)
        got[name] = [dict(i, date=int(datetime.fromisoformat(i['date']).replace(tzinfo=timezone.utc).timestamp()), src=None, cover_ready=i.get('cover'), **{name: i['links'][name]})
                     for i in old.get('items', []) if name in i.get('links', {})]

if not got['dzen'] and not got['vc']:
    print('нет ни одной статьи, blog.json не трогаю', file=sys.stderr)
    sys.exit(0)

# одна статья часто выходит и в Дзене, и на vc.ru: склеиваем по заголовку
merged = {}
for a in got['dzen'] + got['vc']:
    k = key(a['title'])
    m = merged.setdefault(k, {'title': a['title'], 'date': a['date'], 'excerpt': a['excerpt'], 'cover': None, 'links': {}})
    for s in ('dzen', 'vc'):
        if a.get(s):
            m['links'][s] = a[s]
    m['date'] = min(m['date'], a['date'])
    m['excerpt'] = m['excerpt'] or a['excerpt']
    if not m['cover']:
        m['cover'] = a.get('cover_ready') or cover(a.get('src'))

items = sorted(merged.values(), key=lambda a: -a['date'])
for a in items:
    a['date'] = datetime.fromtimestamp(a['date'], timezone.utc).strftime('%Y-%m-%d')

if items == old.get('items'):
    print('без изменений')
    sys.exit(0)
OUT.write_text(json.dumps({
    'updated': datetime.now(timezone.utc).isoformat(timespec='seconds'),
    'channels': {'dzen': f'https://dzen.ru/id/{DZEN}', 'vc': f'https://vc.ru/id{VC}'},
    'items': items,
}, ensure_ascii=False, indent=1) + '\n')
print('записано статей:', len(items))

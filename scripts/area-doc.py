"""着いた時の場面と描写の「読む用」の文書を作る。使い方：python3 scripts/area-doc.py residential 住宅街"""
import json, re, sys
lid, title = sys.argv[1], sys.argv[2]
load = lambda p: json.load(open(p, encoding='utf-8'))
L = next(l for l in load('data/locations/locations.json')['locations'] if l['id'] == lid)
ch = {x['id']: x['name'] for x in load('data/characters/characters.json')}
wc = {x['id']: x['name'] for x in load('data/world_changes/world_changes.json')['worldChanges']}
ids = [a['id'] for a in L['arrivals']]
quest = lambda q: load(f'data/quests/{q}.json')['quest']['title']
def cond(cs):
    o = []
    for c in cs or []:
        t = c['type']
        if t == 'period': o.append('・'.join(c['is']))
        elif t == 'night': o.append('夜' if c['value'] else '夜のほか')
        elif t == 'character': o.append(ch[c['id']] + 'のとき')
        elif t == 'calamity': o.append('長雨の回')
        elif t == 'worldChange': o.append(wc[c['id']] + ('のあと' if c['value'] else 'の前'))
        elif t == 'despairRange': o.append(f"絶望値{c['min']}〜{c['max']}")
        elif t == 'areaNoise': o.append(f"気配が{c['min']}以上")
        elif t == 'truth': o.append('真相：' + c['id'])
        elif t == 'questState': o.append(f"「{quest(c['questId'])}」が" + {'open': '終わっていない', 'normal': '結末B', 'special': '結末A', 'cost': '結末C'}[c['state']])
        elif t == 'arrived': o.append('場面' + 'か'.join(str(ids.index(i) + 1) for i in c['ids']) + ('を読んだ' if c['value'] else 'をまだ読んでいない'))
    return '、'.join(o)
# 挿絵の題は、頼み方の文書の見出しとファイル名から拾う
TITLE = {}
for f in ('area-illustrations', 'area-shopping-illustrations'):
    head = ''
    for r in open(f'docs/{f}.md', encoding='utf-8'):
        if m := re.match(r'### (?:\S+ )?\d\d (.+)', r): head = m[1].strip()
        if head and (m := re.search(r'scene_ev_(\w+)\.png', r)): TITLE.setdefault(m[1], head)
pic = lambda x: [f"（挿絵：{TITLE[x['illust']]}）", ''] if x.get('illust') else []
q = lambda t: '\n'.join('> ' + r + '  ' for r in t.split('\n'))
o = [f'# {title}の文章（読む用）', '', '- `data/locations/locations.json` から `scripts/area-doc.py` で作る。**ネタバレがあります。**',
     '- 着いた時の場面は、1回のランでそれぞれ1度だけ。上から順に、条件に合うものを1回の訪問に1つ出す。',
     '- **太字**の印がついた文は、その条件のときだけ出る。［　］は、ページをめくるボタンの文字。書いていない所は「次へ」。', '', '# 着いた時の場面', '']
for i, a in enumerate(L['arrivals'], 1):
    o += [f"## {i}. {cond(a.get('if')) or '初めて着いた時'}", '']
    for p in a['pages']:
        if p.get('if'): o += [f"**{cond(p['if'])}**", '']
        o += pic(p)
        o += [q(p['text']), '']
        if p.get('next'): o += [f"［{p['next']}］", '']
    o += ['**（最後の文）**', '', *pic(a), q(a['text']), '']
o += ['# ふだんの描写', '', '同じまとまり（slot）から1つ選び、上から3つまでつなげる。', '']
cur = None
for l in L['lines']:
    if l['slot'] != cur:
        cur = l['slot']
        o += [f'## {cur}', '']
    o += [f"**{cond(l.get('if')) or 'いつでも'}**", '', q(l['text']), '']
open(f'docs/area-{lid}.md', 'w', encoding='utf-8').write('\n'.join(o).rstrip() + '\n')

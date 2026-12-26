#!/usr/bin/env python3
"""拠点の襲撃（GDD C96）の読む用の文書 docs/raids.md を作る。文章は data/events/raids.json。

使い方：python3 scripts/raid-doc.py
"""
import json
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
load = lambda p: json.loads((ROOT / 'data' / p).read_text('utf8'))
quote = lambda t: '\n'.join(f'> {l}  ' for l in t.split('\n'))
sign = lambda v: f'＋{v}' if v > 0 else f'−{-v}'
STAT = {'STR': '筋力', 'AGI': '敏捷', 'INT': '知力', 'PER': '感覚', 'WIL': '意志', 'CHA': '魅力'}
WHO = {'echo': '感染者', 'human': '略奪者', 'owner': 'この家の持ち主', 'caller': '去った仲間'}
WHEN = {'back': '拠点に戻った時', 'night': '夜、休んだ時'}
START = {'first': '先制', 'normal': 'ふつう', 'ambush': '不意打ち'}
EVENTS = load('events/raids.json')
NAME = {e['id']: e['title'] for e in EVENTS}
CHAR = {x['id']: x['name'].split(' ')[-1] for x in load('characters/characters.json')}


def cond(x):
    t = x['type']
    if t == 'barricade':
        lo, hi = x.get('min', 0), x.get('max', 3)
        return 'バリケードがない時' if hi == 0 else f'バリケード{lo}段階から' if hi == 3 else f'バリケード{hi}段階まで'
    if t == 'hidden': return {'in': 'いる回', 'gone': 'もういない回'}[x['is']]
    if t == 'eventSeen': return f"「{NAME[x['id']]}」の{'あと' if x['value'] else '前'}"
    if t == 'character': return f"{CHAR[x['id']]}のとき"
    if t == 'decoded': return '相手を解読している時'
    if t == 'worldChange': return '停電のあと' if x['value'] else '停電の前'
    if t == 'flag': return 'つけられていた時'
    return t


def effect(e):
    t = e['type']
    if t == 'combat': return f"戦闘「{START[e['start']]}」"
    if t == 'time': return f"{e['minutes']}分たつ"
    if t == 'loseMaterials': return '素材が半分なくなる'
    if t in ('despair', 'mind', 'hp'): return {'despair': '絶望値', 'mind': '精神力', 'hp': '体力'}[t] + sign(e['value'])
    return {'loseStored': '物置の物が1つなくなる', 'breakBarricade': 'バリケードが1段階こわれる', 'farewell': '遺品をもらい、もう来なくなる'}[t]


L = ['# 拠点の襲撃：全部の文章（読む用）', '',
     '- `scripts/raid-doc.py` で作る。文章を直す時は `data/events/raids.json` を直す。ネタバレがあります。',
     '- 決まり（確率・相手・強制発生・判定の目標）は `docs/raid-plan.md` の1章。絵の頼み方は `docs/raid-illustrations.md`。',
     '- ［　］はページをめくるボタン、▶は選択肢。{mate} は去った仲間の名前、{call} と {calm} はその仲間の声、{keep} は遺品。', '',
     '| 場面 | 相手 | いつ |', '|---|---|---|']
L += [f"| {e['title']} | {WHO[e['raid']['who']]} | {WHEN[e['raid']['when']]} |" for e in EVENTS]
for i, e in enumerate(EVENTS, 1):
    L += ['', '---', '', f"# {i}. {e['title']}（{WHO[e['raid']['who']]}・{WHEN[e['raid']['when']]}）"]
    fights = {}
    for nid, n in e['nodes'].items():
        if nid != 'start':
            src = next(ch['label'] for ch in e['nodes']['start']['choices'] if ch['success'].get('next') == nid)
            L += ['', f'### 「{src}」のあと']
        for p in n.get('pages', []):
            if 'if' in p: L += ['', f"**{'・'.join(cond(x) for x in p['if'])}**"]
            L += ['', quote(p['text'])]
            if 'next' in p: L += ['', f"［{p['next']}］"]
        texts = n['text']['map'] if isinstance(n['text'], dict) else {None: n['text']}
        for k, t in texts.items():
            if k: L += ['', f"**{cond({'type': 'hidden', 'is': k})}**"]
            L += ['', quote(t)]
        for ch in n['choices']:
            if nid != 'start':
                L += ['', f"［{ch['label']}］"]
                continue
            note = '・'.join(cond(x) for x in ch.get('visibleIf', []))
            chk = ch.get('check')
            how = f"判定：{STAT[chk['stat']]}{chk['difficulty']}" if chk else '判定なし'
            L += ['', f"### ▶ {ch['label']}（{how}{'。' + note if note else ''}）"]
            for k, w in (('success', '成功'), ('failure', '失敗')):
                o = ch.get(k)
                if not o: continue
                effs = o.get('effects', [])
                for x in effs:
                    if x['type'] == 'combat': fights = x['open']
                peace = not any(x['type'] == 'combat' for x in effs)
                L += ['', f"{f'**{w}** ' if chk else ''}→ {'。'.join((['戦わない'] if peace else []) + [effect(x) for x in effs])}", '', quote(o['text'])]
    L += ['', '### 戦闘の始まりの文', '']
    for k, t in fights.items(): L += [f'**{START[k]}**', '', quote(t), '']
r = load('escape/escape.json')['raid']['text']
L += ['---', '', '# 前ぶれと、終わったあとの文', '', '**略奪者から逃げたあと（つけられている）**', '', quote(r['followed']), '',
      '**噛まれた仲間が去った時の、最後に足す文**', '', quote(r['lost'])]
for k, t in r['win'].items(): L += ['', f'**勝った時：{WHO[k]}**', '', quote(t)]
(ROOT / 'docs/raids.md').write_text('\n'.join(L) + '\n', 'utf8')

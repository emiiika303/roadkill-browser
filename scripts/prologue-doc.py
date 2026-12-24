"""導入の話を、読む用の文書にする： python3 scripts/prologue-doc.py → docs/prologue.md"""
import json
import re

T = json.load(open('data/text/prologue.json', encoding='utf-8'))
NAMES = {c['id']: c['name'] for c in json.load(open('data/characters/characters.json', encoding='utf-8'))}
out = ['# 導入の話（読む用）', '', '- `data/text/prologue.json` から作った一覧。直すときはデータを直して、`python3 scripts/prologue-doc.py` で作り直す。', '- ［　］は、ページをめくるボタンの文字。', '- 順番：前ぶれ → キャラごとの話 → 夜 → 街を出る理由 → 車。2回目からは「短く読む」「飛ばして始める」を選べる。', '']


# 挿絵の題は、挿絵の一覧（docs/prologue-illustrations.md）の見出しから
DOC = open('docs/prologue-illustrations.md', encoding='utf-8').read()
ART = {m[1]: m[0] for m in re.findall(r'^### (.+)\n\n- ファイル名：`scene_ev_(.+?)\.png`', DOC, re.M)}


def pages(ps):
    for p in ps:
        if p.get('if'):
            out.extend(['**長雨の回**', ''])
        out.extend(['> ' + '  \n> '.join(p['text'].split('\n')), ''])
        if p.get('illust'):
            out.extend([f"（絵：{ART[p['illust']]}）", ''])
        if p.get('next'):
            out.extend([f"［{p['next']}］", ''])


def scene(x):
    out.extend([f"### {x['title']}（{x['period']}）", ''])
    pages(x['pages'])
    if x.get('ask'):
        out.extend(['> ' + '  \n> '.join(x['ask']['text'].split('\n')), ''])
        for ch in x['ask']['choices']:
            out.extend([f"**▶ {ch['label']}**", ''])
            pages(ch['pages'])


out.extend(['## 1. 前ぶれ（共通）', ''])
[scene(x) for x in T['omen']]
for k, list_ in T['stories'].items():
    out.extend([f'## 2. {NAMES[k]}の話', ''])
    [scene(x) for x in list_]
out.extend(['## 3. 夜（共通）', ''])
[scene(x) for x in T['night']]
for k, x in T['why'].items():
    out.extend([f'## 4. {NAMES[k]}が街を出る理由', ''])
    scene(x)
out.extend(['## 5. 車（共通）', ''])
scene(T['car'])
out.extend(['## 短い話（2回目から）', ''])
scene(T['short'])
open('docs/prologue.md', 'w', encoding='utf-8').write('\n'.join(out))

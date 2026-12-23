"""小さな依頼の、読む用の文章を data/quests/ から作る。
使い方：python3 scripts/quest-doc.py q_delivery > 出力.md
場面は、ファイルに並んだ順（サブの場面は、最後の結末の前）に出す。"""
import json
import sys

d = json.load(open(f'data/quests/{sys.argv[1]}.json'))
q = d['quest']
names = {'aoi': '葵', 'miho': '美穂', 'takuya': '拓也', 'nanami': '七海', 'toko': '透子'}
out = [f"# {q['title']}（読む用）", '', '〔　〕は、めくるボタンの文字。ネタバレがあります。', '', q['summary'], '']


def quote(t):
    return ['> ' + x + '  ' for x in t.split('\n')] + ['']


def page(p):
    for c in p.get('if', []):
        if c['type'] == 'character':
            out.extend([f"**{names[c['id']]}のとき**", ''])
        elif c['type'] == 'flag' and c['value']:
            out.extend(['**もう一度来たとき**', ''])
    out.extend(quote(p['text']))
    if p.get('next'):
        out.extend([f"〔{p['next']}〕", ''])


subs = {s['eventId'] for s in q.get('sub', {}).get('stages', [])}
for e in d['events']:
    out.extend([f"## {'［サブ］' if e['id'] in subs else ''}{e['title']}", ''])
    for i, (nid, n) in enumerate(e['nodes'].items()):
        if i:
            out.extend(['---', ''])
        for p in n.get('pages', []):
            page(p)
        out.extend(quote(n['text']))
        for c in n['choices']:
            for key, mark in (('success', ''), ('failure', '（失敗）')):
                r = c.get(key)
                if r:
                    out.extend([f"**▶ {c['label']}{mark}**", ''])
                    if r.get('text'):
                        out.extend(quote(r['text']))
for e in sorted(q['endings'], key=lambda x: x['route']):
    out.extend([f"## 結末{e['route']}：{e['title']}", ''])
    for p in e.get('epilogue', []):
        page(p)
    out.extend(quote(e['text']))
print('\n'.join(out))

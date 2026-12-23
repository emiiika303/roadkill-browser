"""小さな依頼の、読む用の文章を data/quests/ から作る。
使い方：python3 scripts/quest-doc.py q_factory q_station q_delivery q_bus q_gas > docs/quest-small.md
場面は、ファイルに並んだ順（サブの場面は、最後の結末の前）に出す。"""
import json
import sys

names = {'aoi': '葵', 'miho': '美穂', 'takuya': '拓也', 'nanami': '七海', 'toko': '透子'}
out = ['# 小さな依頼（読む用）', '', '〔　〕は、めくるボタンの文字。ネタバレがあります。', '']


def quote(t):
    return ['> ' + x + '  ' for x in t.split('\n')] + ['']


def page(p):
    marks = [f"{names[c['id']]}のとき" for c in p.get('if', []) if c['type'] == 'character']
    flags = [c['key'] for c in p.get('if', []) if c['type'] == 'flag' and c['value']]
    if flags:
        marks.append('翔太を連れてきたとき' if 'gas_saved' in flags else 'もう一度来たとき')
    if marks:
        out.extend([f"**{'・'.join(marks)}**", ''])
    out.extend(quote(p['text']))
    if p.get('next'):
        out.extend([f"〔{p['next']}〕", ''])


for qid in sys.argv[1:]:
    d = json.load(open(f'data/quests/{qid}.json'))
    q = d['quest']
    out.extend([f"## {q['title']}", '', q['summary'], ''])
    subs = {s['eventId'] for s in q.get('sub', {}).get('stages', [])}
    for e in d['events']:
        out.extend([f"### {'［サブ］' if e['id'] in subs else ''}{e['title']}", ''])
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
        out.extend([f"### 結末{e['route']}：{e['title']}", ''])
        for p in e.get('epilogue', []):
            page(p)
        out.extend(quote(e['text']))
print('\n'.join(out))

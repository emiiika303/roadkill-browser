"""感染者の台詞を、読む用の一覧にする： python3 scripts/echo-doc.py → docs/echo-lines.md"""
import json

E = [e for e in json.load(open('data/enemies/enemies.json', encoding='utf-8')) if e.get('echo')]
KINDS = [('meet', '遭遇'), ('murmur', 'つぶやき'), ('rage', '激昂・攻撃'), ('hurt', 'ダメージ'), ('fall', '撃破（応えていない）'), ('fallCalm', '撃破（応えた後）'), ('right', '正しく応えた'), ('wrong', '誤って応えた')]
total = sum(len(v) for e in E for v in e['echo']['speech'].values())
out = ['# 感染者の台詞（読む用）', '', '`data/enemies/enemies.json` の `echo.speech` から作った一覧。直すときはデータを直して、`python3 scripts/echo-doc.py` で作り直す。**ネタバレがあります。**', '',
       f'全{len(E)}種類・{total}個。`{{player}}` には、操作キャラの下の名前が入る。', '', '- 漢字とカタカナだけ。声をのばし、とぎれさせる。壊れ方は、人によって変える（決まりは `docs/writing-guide.md` の5.3）', '- 「正しく応えた」のひと言だけ、ひらがなに戻る', '']
groups = [('ふつうの感染者', [e for e in E if not e.get('isBoss') and not e['id'].startswith('EN15_')]), ('主', [e for e in E if e.get('isBoss')]), ('呼ぶ者（元の仲間）', [e for e in E if e['id'].startswith('EN15_')])]
for i, (g, es) in enumerate(groups, 1):
    out += [f'## {i}. {g}（{len(es)}種）', '']
    for e in es:
        out += [f"### {e['epithet']}（{e['name']}）" if e.get('epithet') else f"### {e['name']}", '', e['echo']['lifeRecord'], '', '| 場面 | 台詞 |', '|---|---|']
        sp = e['echo']['speech']
        out += [f"| {n} | {'<br>'.join('「' + x + '」' for x in sp[k])} |" for k, n in KINDS if k in sp] + ['']
open('docs/echo-lines.md', 'w', encoding='utf-8').write('\n'.join(out))

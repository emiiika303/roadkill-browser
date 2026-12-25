#!/usr/bin/env python3
"""影（遭遇の前置き、GDD C70）の読む用の文書 docs/encounter-（場所）.md を作る。

文章は data/events/shades.json、絵の頼み方はこのファイルの ART。住宅街は、見本の文書をそのまま使うので作らない。
使い方：python3 scripts/encounter-doc.py
"""
import json
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
PLACES = {
    'shopping': ('商店街', 'アーケードのある商店街', 'scene_shopping.png（商店街の絵）'),
    'station': ('駅前', '駅前の広場', 'scene_station.png（駅前の絵）'),
    'hospital': ('病院地区', '総合病院の敷地', 'scene_hospital.png（病院の絵）'),
    'school': ('学校地区', '中学校の校庭', 'scene_school.png（学校の絵）'),
    'highway': ('幹線道路', '車が何台も止まったままの幹線道路', 'scene_highway.png（幹線道路の絵）'),
    'industrial': ('工業地帯', '古い工場の並ぶ工業地帯', 'scene_industrial.png（工業地帯の絵）'),
    'river': ('河川・郊外', '川の堤防', 'scene_river.png（河川の絵）'),
}
ART = {
    'stall': '八百屋の店先。低い木の台の前に、人の影がしゃがみ、足もとの木箱から台の上へ、片手で小さな物を置いている。通路の反対側から見た構図。台の上の物は小さな黒いかたまりで、何かは分からない。店の中は白くかすんでいる。',
    'shutter': '閉まったシャッターが並ぶ通り。一枚のシャッターに、人の影が横向きに立ち、耳と片手を当てている。もう片方の手は体の影に重なり、何かを持っているのかどうかは分からない。少し離れた横から見た構図。',
    'mannequin': '洋品店の前の通路に、同じ背丈の黒い影が五体、横一列に並んで立っている。どれもまっすぐ前を向き、腕を自然に下ろした、まったく同じ立ち姿。正面の離れた所から見た構図。どれが人で、どれがマネキンなのかは、絵からは分からない。',
    'queue': 'バス乗り場の、地面に引かれた長い白い線。その途中に、人の影が一人だけ横向きに立っている。前にもうしろにも、誰もいない。鞄などの持ち物は描かない。少し離れた横から見た構図。線は画面の左右の端まで続く。',
    'halt': '駅の入口の前に、人の影が一人立ち、片手を顔の高さに上げて、手のひらをこちらに向けている。「止まれ」の合図。もう片方の腕は体の影に重なる。腰の高さに、ロープが横に一本張ってある。入口の中は白くかすんでいる。帽子はかぶっていない。',
    'shout': '広い駅前広場のまん中に、人の影が一人立ち、両手を口の横に当てて、大声で呼ぶ姿勢をしている。体は少し横を向く。まわりに広く何もない地面を残し、遠くに駅と建物の輪郭だけが見える。建物の窓に人は描かない。',
    'pulse': '病院の玄関前の長いベンチ。その上に、人の形の黒いかたまりが横たわっている。横に人の影が片膝をつき、かたまりの端に手をそえている。横たわる物が本物の人かどうかは、分からない形にする。帽子はかぶっていない。少し離れた横から見た構図。',
    'window': '病院の建物の一階の窓。その外に人の影が横向きに立ち、少し背のびをして、両手をガラスにつけて中をのぞいている。部屋の中は真っ白にかすんで、何も見えない。手前に低い植えこみがある。',
    'cars': '病院の駐車場に、車が何台も並んで止まっている。その一台の横で、人の影が少し腰をかがめ、窓から中をのぞいている。片手は車の屋根の上。車の中は暗くて見えない。帽子はかぶっていない。車の列が画面の奥まで続く。',
    'tap': '校庭のすみの、コンクリートの長い水飲み場。蛇口がいくつも並ぶ。人の影が腰をかがめ、その一つに顔を近づけている。手は台のふちに置く。水は描かない。少し離れた横から見た構図。',
    'ball': '校舎の壁に向かって、人の影が一人立ち、片手を上げてボールを投げようとしている。ボールは、手のすぐ先に小さな黒い丸で描く。校庭は広く、ほかに誰もいない。校舎の窓は暗く、人は描かない。体つきは、若いか大人か分からないようにする。',
    'pool': '学校のプール。ふちのコンクリートに、人の影が腹ばいになり、片腕を水の中へ入れている。顔は水面の近くで、影に重なって見えない。水の中に何があるかは描かない。うしろに金網の柵。少し離れた横から見た構図。',
    'hood': '道に止まった一台の車。前のふた（ボンネット）が大きく開いている。人の影が、その中へ上半身を入れてかがんでいる。両手は車に隠れて見えない。帽子や道具は描かない。ななめうしろの離れた所から見た構図。奥に、止まった車の列がかすんで見える。',
    'line': '広い道のまん中に、白い線が奥までまっすぐ続いている。その線の上を、人の影が両腕を左右に広げ、こちらへ向かって歩いてくる。まだ少し遠い。両側に、止まった車がかすんで見える。',
    'bridge': '道の上にかかる歩道橋を、下の道から見上げた構図。橋のまん中に、人の影が一人立ち、手すりの向こうで、片手を頭の高さに上げて振っている。帽子はかぶっていない。橋の柱と階段は、左右の端に見える。空は白く、何も描かない。',
    'scrap': '工場の空き地に積まれた、鉄くずの大きな山。人の影がその前にしゃがみ、両手で鉄の板を持ち上げている。山のすき間に何があるかは描かない。帽子やヘルメット、斧などの道具は描かない。少し離れた横から見た構図。',
    'meal': '大きな四角いコンテナの陰の地面に、人の影が、こちらに背を向けて座っている。少しうつむき、両手を口もとに寄せている。何を持っているのかは、体の影に隠れて見えない。体つきはふつうの大人。少し離れたうしろから見た構図。',
    'gate': '工場の、鉄の格子の門。太い鎖が巻いてある。門の内側に、人の影がこちらを向いて立ち、両手で格子をつかんでいる。うしろの工場は白くかすんでいる。帽子はかぶっていない。門の正面の、少し離れた所から見た構図。',
    'nap': '草の生えた堤防の斜面に、人の影があお向けに寝ころび、両手を頭の下に組んで、片膝を立てている。昼寝の姿勢。少し離れた下のほうから見た構図。斜面の上の線が、画面を横切る。',
    'rope': '川の岸に、人の影が立ち、両手で太い綱を引いている。体を少しうしろへ傾け、足をふんばる。綱はまっすぐ川の水面へのび、その先は水の中に消えて見えない。帽子や釣り竿は描かない。横から見た構図。',
    'sandbag': '堤防の上に、土のうが低く積んである。その横で、人の影が、土のうを一つ肩にかついで立っている。ヘルメットや帽子、道具は描かない。ななめ下の離れた所から見た構図。川は、画面の奥にかすんで見える。',
}
EDGE = {'heard': '声を聞いた', 'braced': '身構えた', 'sprained': '足をくじいた', 'loud': '響いた音', 'struck': None}
START = {'first': '先制', 'normal': 'ふつう', 'ambush': '不意打ち'}
STAT = {'PER': '感覚', 'AGI': '敏捷', 'CHA': '魅力', 'STR': '筋力'}
WHO = {'echo': '感染者', 'person': '襲ってこない人', 'looter': '略奪者', 'guard': '自警団', 'scared': '怯えた生存者'}


def load(path):
    d = json.loads((ROOT / 'data' / path).read_text('utf8'))
    return d if isinstance(d, list) else next(v for v in d.values() if isinstance(v, list))


ENEMY = {e['id']: e['name'] for e in load('enemies/enemies.json')}
ITEM = {e['id']: e['name'] for e in load('items/items.json') + load('materials/materials.json')}
quote = lambda t: '\n'.join(f'> {l}  ' for l in t.split('\n'))
sign = lambda v: f'＋{v}' if v > 0 else f'−{-v}'


def result(effects):
    fight = next((e for e in effects if e['type'] == 'combat'), None)
    if fight:
        edge = fight.get('edge')
        name = EDGE.get(edge) or START[fight['start']]
        return f'戦闘「{name}」' + ('。敵の体力−3で始まる' if edge == 'struck' else '')
    out = ['戦わない']
    for e in effects:
        t = e['type']
        if t == 'time': out.append(f"{e['minutes']}分たつ")
        elif t == 'material': out.append(f"{ITEM[e['materialId']]}を{e['qty']}つもらう")
        elif t == 'item': out.append(f"{ITEM[e['itemId']]}を{e['qty']}つもらう")
        else: out.append({'despair': '絶望値', 'mind': '精神力', 'hp': '体力'}[t] + sign(e['value']))
    return '。'.join(out)


def who_name(who, out):
    fight = next((e for e in out.get('effects', []) if e['type'] == 'combat'), None)
    return f'感染者（{ENEMY[fight["enemies"][0]]}）' if fight and who == 'echo' else WHO[who]


def write(area):
    name, place, ref = PLACES[area]
    shades = [e for e in load('events/shades.json') if e['area'] == area]
    L = [f'# 遭遇の前置き「影」：{name}（読む用）', '',
         '- `scripts/encounter-doc.py` で作る。文章を直す時は `data/events/shades.json` を直す。ネタバレがあります。',
         '- きまりと、その戦闘だけの効果は、住宅街と同じ（`docs/encounter-residential.md` の「1.」）。数字はすべて仮。',
         '- 影の絵3枚は組み込み済み（2026-12-24）。', '', '# 1. 正体の割合', '',
         '| 影 | 感染者 | 襲ってこない人 | 敵になる人間 |', '|---|---:|---:|---:|']
    for i, e in enumerate(shades, 1):
        t = {x['value']: x['weight'] for x in e['hiddenStateRoll']['table']}
        foe = next((k for k in t if k not in ('echo', 'person')), None)
        L.append(f"| {i} {e['title']} | {t['echo']}% | {t['person']}% | {f'{t[foe]}%（{WHO[foe]}）' if foe else '—'} |")
    L += ['', '# 2. 影と文章']
    opens = []
    for i, e in enumerate(shades, 1):
        start = e['nodes']['start']
        L += ['', f"## 影{i}　{e['title']}", '', quote(start['pages'][0]['text'])]
        hints = {}
        for k, t in start['text']['map'].items(): hints.setdefault(t, []).append(WHO[k])
        for t, ks in hints.items(): L += ['', f"**手がかり（{'・'.join(ks)}）**", '', quote(t)]
        opens += ['', f"### {e['title']}"]
        for nid, node in e['nodes'].items():
            if nid != 'start': L += ['', f'### 気づかれなかった時の場面', '', quote(node['text'])]
            for ch in node['choices']:
                check = ch.get('check')
                L += ['', f"### ▶ {ch['label']}" + (f"（判定：{STAT[check['stat']]}{check['difficulty']}）" if check else '')]
                for key, word in (('success', '成功'), ('failure', '失敗')):
                    o = ch.get(key)
                    if not o: continue
                    outs = o['byHidden']['map'] if 'byHidden' in o else {None: o}
                    for who, x in outs.items():
                        label = who_name(who, x) if who else ('どれでも' if nid == 'start' else WHO[next(k for k in start['text']['map'] if k not in ('echo', 'person'))])
                        tail = f'・{word}' if check else ''
                        then = '戦うか、離れるかを選べる（下の場面）' if x.get('next') else result(x.get('effects', []))
                        L += ['', f'**{label}{tail}** → {then}', '', quote(x['text'])]
                        for f in x.get('effects', []):
                            if f['type'] == 'combat':
                                for k, t in f['open'].items():
                                    note = '（葵の［サバイバーの勘］や大塚で、不意打ちを防いだ時）' if k == 'normal' and f['start'] == 'ambush' else ''
                                    opens += ['', f"**{ch['label']}{tail}：{label}・{START[k]}{note}**", '', quote(t)]
    L += ['', '# 3. 影の絵（3枚。組み込み済み）', '',
          '**同じ絵を、感染者の時にも人間の時にも使う。** 絵だけで正体が分かってはいけない。気をつけることは、住宅街と同じ（`docs/encounter-residential.md` の「3.1」）。大きさは、住宅街の影と同じ512×288。', '',
          f'「共通の頼み方」のあとに、作りたい絵の文をつなげて使う。添える絵は、どれも {ref}。', '',
          '## 共通の頼み方', '', '```',
          f'昔の白黒ホラー漫画のような、ペンとインクの挿絵。白と黒の2色だけで、灰色は点と細い線で表す。横長16:9。1989年の日本の地方都市の、{place}。',
          '人物は一人だけで、全身を真っ黒に塗りつぶした影にする。輪郭だけが見え、顔、目、髪型、服の柄は分からない。男か女かも分からない、ふつうの体つきの大人。姿勢は自然で、怪物のようにしない。背景は白くかすませ、影がはっきり浮かび上がるようにする。空と月は画面に入れない。',
          '血や傷は描かない。文字、ふきだし、枠線、署名は入れない。実在の人物や、ほかの作品のキャラクターに似せない。', '```']
    for i, e in enumerate(shades, 1):
        sid = e['illust'].removeprefix('shade_')
        art = ART[sid]
        extra = {'mannequin': '「共通の頼み方」の「人物は一人だけで、全身を」は、「人の形は五体で、どれも全身を」に替える。', 'pulse': '横たわる物は、人物の数に入れない。'}.get(sid)
        L += ['', f"### 影{i} {e['title']}", '', f"- ファイル名：`scene_ev_shade_{sid}.png`"] + ([f'- {extra}'] if extra else []) + ['', '```', art, '```']
    L += ['', '# 4. 影のあとの戦闘の、始まりの文', '',
          'いつもの登場文は「はじめて姿を見る」文なので、影のあとは下の文に替える。{who} は相手の呼び方、{me} は主人公の名前。'] + opens
    (ROOT / f'docs/encounter-{area}.md').write_text('\n'.join(L) + '\n', 'utf8')


for a in PLACES: write(a)

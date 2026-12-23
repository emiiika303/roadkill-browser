/**
 * サウンドテスト画面（ゲーム本編とは別のページ：soundtest.html）。
 * 新しい音源（src/sound/）の試作を、BGM・効果音ごとに試聴・調整・WAV書き出しできる。
 * ゲームのデータ・セーブ・設定には触れない（音量の設定は、このページだけの保存場所に置く）。
 */
import './font';
import './style.css';
import { BGM, BGM_CANDIDATES, BGM_EARLIER, BGM_PLAN } from '../sound/data/bgm';
import { SFX, SFX_PLAN } from '../sound/data/sfx';
import { NEXT_PREFIX, SFX_NEXT } from '../sound/data/sfx-next';
import { EARLIER_PREFIX, SFX_EARLIER } from '../sound/data/sfx-v1';
import { SFX_V2, V2_PREFIX } from '../sound/data/sfx-v2';
import { CHANNELS, type ChannelId, type Chip, type SfxData } from '../sound/driver';
import { LEVEL_MAX, SoundPlayer } from '../sound/player';
import { renderSfx, renderSong, withLoopPreview } from '../sound/render';
import { encodeWav } from '../sound/wav';
import type { MeterMsg } from '../sound/worklet';

const root = document.getElementById('app');
if (!root) throw new Error('#app が見つかりません');

function safeStorage(): Storage | null {
  try {
    return window.localStorage;
  } catch {
    return null;
  }
}

const player = new SoundPlayer(safeStorage());
const CH_LABEL: Record<ChannelId, string> = { p1: 'パルス1', p2: 'パルス2', tri: '三角波', noise: 'ノイズ', dpcm: 'DPCM' };
const CH_SHORT: Record<ChannelId, string> = { p1: 'P1', p2: 'P2', tri: '三角', noise: 'ノイズ', dpcm: 'DPCM' };
const HEART_STEPS = [0, 72, 120] as const;
const HEART_LABEL = ['なし', 'ゆっくり', '速い'];

let selected = BGM_CANDIDATES[0]?.id ?? 'title';
let lastSfx: string | null = null;
/** 試聴する効果音の組：前の音（聴き比べ用）か、ゲームの音か */
const SET_IDS = ['next', 'game', 'v2', 'earlier'] as const;
type SfxSet = (typeof SET_IDS)[number];
/** 試聴待ちの新しい案がある効果音 */
const NEXT_IDS = Object.keys(SFX_NEXT);
let sfxSet: SfxSet = NEXT_IDS.length ? 'next' : 'game';
let heartIndex = 0;
let meter: MeterMsg | null = null;

const esc = (s: string): string => s.replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);

root.innerHTML = `
  <h1>ROADKILL サウンドテスト</h1>
  <p class="sub">ファミコン（2A03）風の5チャンネルの音源と、ゲームボーイ（DMG）風の4チャンネルの音源。BGMはどちらでも聴ける。効果音はファミコン風。「ゲームの曲」はゲームで鳴っている曲、「新しい案」はまだゲームに入れていない曲。</p>
  <div class="grid">
    <section class="win" aria-labelledby="h-bgm">
      <h2 id="h-bgm">BGM</h2>
      <div class="row" role="group" aria-label="BGMを鳴らす音源">
        <button class="btn" id="chip-gb" aria-pressed="true">ゲームの音源（ゲームボーイ風）</button>
        <button class="btn" id="chip-nes" aria-pressed="false">前の音源（ファミコン風）</button>
      </div>
      <p class="note" style="margin-bottom:10px">曲を鳴らしたまま切りかえると、同じ曲を頭から、選んだ音源で鳴らす。</p>
      <div class="list" id="bgm-list">
        ${[...BGM_CANDIDATES.map((b) => ({ id: b.id, sub: `${b.use}・試聴待ち`, tag: '新しい案' })),
          ...BGM_PLAN.filter((b) => BGM[b.id]).map((b) => ({ id: b.id, sub: `${b.use}・${b.mood}`, tag: 'ゲームの曲' })),
          ...BGM_EARLIER.map((id) => ({ id, sub: '聴き比べ用', tag: '前の案' }))]
          .map((b) => `<button class="btn song" data-bgm="${esc(b.id)}">
            <span aria-hidden="true">♪</span>
            <span>${esc(BGM[b.id]?.title ?? '')}<br><span class="id">${esc(b.id)} ／ ${esc(b.sub)}</span></span>
            <span class="tag">${b.tag}</span>
          </button>`).join('')}
      </div>
      <div class="row" style="margin-top:10px">
        <button class="btn" id="play">▶ 再生</button>
        <button class="btn" id="stop">■ 停止</button>
        <button class="btn" id="loop" aria-pressed="true">ループ：あり</button>
        <button class="btn" id="wav-bgm">WAVで書き出す</button>
      </div>
      <div class="now">
        <div id="now">―</div>
        <p class="note" id="bgm-note"></p>
      </div>
      <div class="meters" id="meters">
        ${CHANNELS.map(
          (ch) => `<button class="meter" data-ch="${ch}" aria-pressed="false" title="${CH_LABEL[ch]}：押すとBGMのこのチャンネルを消す" aria-label="${CH_LABEL[ch]}">
            <span class="ch">${CH_SHORT[ch]}</span><span class="bar">${'<i></i>'.repeat(15)}</span><span class="who"></span></button>`,
        ).join('')}
      </div>
      <p class="note">チャンネルを押すと、BGMのそのチャンネルを消せる。点線のメーターは効果音が使っている。</p>
      ${
        BGM_PLAN.some((b) => !BGM[b.id])
          ? `<div class="sfxgroup"><h3>承認のあとに作る曲（${BGM_PLAN.filter((b) => !BGM[b.id]).length}曲）</h3>
        <ul class="plan">${BGM_PLAN.filter((b) => !BGM[b.id])
          .map((b) => `<li><span class="id">${esc(b.id)}</span> ${esc(b.use)}・${esc(b.mood)}</li>`)
          .join('')}</ul>
      </div>`
          : ''
      }
    </section>

    <div class="list" style="gap:12px">
      <section class="win" aria-labelledby="h-param">
        <h2 id="h-param">パラメータ（ゲームの状態のまね）</h2>
        <label class="ctl"><span>テンポ</span><input type="range" id="tempo" min="80" max="130" step="5" value="100"><output id="tempo-o">×1.00</output></label>
        <label class="ctl danger"><span>絶望値</span><input type="range" id="despair" min="0" max="100" step="10" value="0"><output id="despair-o">0</output></label>
        <div class="row">
          <button class="btn" id="night" aria-pressed="false">夜：なし</button>
          <button class="btn" id="heart">低い体力の心音：なし</button>
        </div>
        <p class="note">テンポ＝危険な状況での速さ。絶望値＝高いほど旋律がゆらぎ、2つのパルス波がずれてうなる。夜＝曲が決めたチャンネルを抜く（探索ではパルス2とノイズ）。心音＝効果音「心臓の鼓動」をくり返す（DPCMだけを使い、BGMの旋律と低音は消さない）。</p>
      </section>

      <section class="win" aria-labelledby="h-vol">
        <h2 id="h-vol">音量（この端末に保存）</h2>
        <label class="ctl"><span>BGM</span><input type="range" id="vol-bgm" min="0" max="${LEVEL_MAX}" step="1"><output id="vol-bgm-o"></output></label>
        <label class="ctl"><span>効果音</span><input type="range" id="vol-sfx" min="0" max="${LEVEL_MAX}" step="1"><output id="vol-sfx-o"></output></label>
        <div class="row"><button class="btn" id="mute" aria-pressed="false">ミュート：なし</button></div>
      </section>

      <section class="win" aria-labelledby="h-sfx">
        <h2 id="h-sfx">効果音</h2>
        <div class="row" role="group" aria-label="聴く効果音の組">
          ${NEXT_IDS.length ? `<button class="btn" id="set-next" aria-pressed="true">新しい案（${NEXT_IDS.length}種）</button>` : ''}
          <button class="btn" id="set-game" aria-pressed="false">ゲームの音</button>
          <button class="btn" id="set-v2" aria-pressed="false">1つ前の音（${Object.keys(SFX_V2).length}種）</button>
          <button class="btn" id="set-earlier" aria-pressed="false">最初の音</button>
        </div>
        <p class="note">組を切りかえると、最後に押した音をその組で鳴らす（聴き比べ用）。</p>
        ${SFX_PLAN.map(
          (g) => `<div class="sfxgroup"><h3>${esc(g.group)}</h3><div class="sfxgrid">
            ${g.items
              .map((it) => {
                const made = !!SFX[it.id];
                return `<button class="btn" data-sfx="${esc(it.id)}" ${made ? '' : 'disabled'}>${esc(it.name)}<small>${esc(it.id)}${made ? '' : '・承認後'}</small></button>`;
              })
              .join('')}
          </div></div>`,
        ).join('')}
        <div class="now">
          <div id="sfx-now">―</div>
          <p class="note" id="sfx-note"></p>
          <div class="row"><button class="btn" id="wav-sfx" disabled>この効果音をWAVで書き出す</button></div>
        </div>
      </section>
    </div>
  </div>

  <section class="win" style="margin-top:12px" aria-labelledby="h-out">
    <h2 id="h-out">書き出したWAV</h2>
    <div class="toast" id="toast">BGMは「全体（前奏＋2周）＋継ぎ目のあとの8秒」、効果音は1回ぶん。今のパラメータで書き出す。</div>
    <div id="outs" class="list"></div>
  </section>

  <p class="foot" id="foot">キー：スペース＝再生／停止、Esc＝すべて止める。</p>

  <div id="gate">
    <div>
      <button class="btn" id="gate-btn">▶ 音を出す</button>
      <p>ブラウザの決まりで、最初に1回押すと音が出せるようになる。<br>iPhoneは消音スイッチを切ると確実。</p>
    </div>
  </div>
`;

const $ = <T extends HTMLElement>(id: string): T => {
  const el = document.getElementById(id);
  if (!el) throw new Error(`#${id} がない`);
  return el as T;
};

/** ゲームボーイの音源では、三角波のところが波形メモリ、DPCMのところが太鼓（波形メモリとノイズで鳴らす）になる */
const GB_SHORT: Record<ChannelId, string> = { p1: 'P1', p2: 'P2', tri: '波形', noise: 'ノイズ', dpcm: '太鼓' };
const GB_LABEL: Record<ChannelId, string> = { p1: 'パルス1', p2: 'パルス2', tri: '波形メモリ', noise: 'ノイズ', dpcm: '太鼓（波形メモリとノイズで鳴らす）' };

function chooseChip(chip: Chip): void {
  player.setParams({ chip });
  $('chip-gb').setAttribute('aria-pressed', String(chip === 'gb'));
  $('chip-nes').setAttribute('aria-pressed', String(chip === 'nes'));
  document.querySelectorAll<HTMLButtonElement>('.meter').forEach((el) => {
    const ch = el.dataset['ch'] as ChannelId;
    const label = (chip === 'gb' ? GB_LABEL : CH_LABEL)[ch];
    const name = el.querySelector('.ch');
    if (name) name.textContent = (chip === 'gb' ? GB_SHORT : CH_SHORT)[ch];
    el.title = `${label}：押すとBGMのこのチャンネルを消す`;
    el.setAttribute('aria-label', label);
  });
}

function selectBgm(id: string): void {
  selected = id;
  for (const b of document.querySelectorAll<HTMLButtonElement>('[data-bgm]')) b.classList.toggle('sel', b.dataset['bgm'] === id);
  const data = BGM[id];
  $('bgm-note').textContent = data ? data.note : '';
  renderNow();
}

function renderNow(): void {
  const data = BGM[selected];
  const playingId = meter && !meter.done ? meter.music : null;
  const head = data ? `${data.id}「${data.title}」` : selected;
  if (playingId && meter) {
    const bars = Math.ceil(meter.rows / 16);
    const bar = Math.min(bars, Math.floor(Math.max(0, meter.row - 1) / 16) + 1);
    const p = BGM[playingId];
    $('now').innerHTML = `<b class="playing">▶ ${esc(playingId)}「${esc(p?.title ?? '')}」</b>　小節 ${bar}／${bars}　くり返し ${meter.loops}回`;
  } else if (player.mode === 'buffer' && player.currentMusic) {
    $('now').innerHTML = `<b class="playing">▶ ${esc(head)}</b>（代わりの方法では小節とメーターは出ない）`;
  } else {
    $('now').textContent = `■ 停止中（選択：${head}）`;
  }
}

function renderMeters(): void {
  const chans = meter?.channels ?? [];
  document.querySelectorAll<HTMLButtonElement>('.meter').forEach((el, i) => {
    const m = chans[i];
    const vol = m?.owner ? m.volume : 0;
    el.classList.toggle('sfx', m?.owner === 'sfx');
    el.querySelectorAll('i').forEach((seg, k) => seg.classList.toggle('on', k < vol));
    const who = el.querySelector('.who');
    if (who) who.textContent = el.getAttribute('aria-pressed') === 'true' ? '' : m?.owner === 'sfx' ? '効果音' : m?.owner === 'bgm' ? 'BGM' : '';
  });
}

player.setMeterListener((m) => {
  meter = m;
  renderNow();
  renderMeters();
});

async function ensureStarted(): Promise<void> {
  if (player.ready) return;
  await player.start();
  $('gate').hidden = true;
  $('foot').textContent = `キー：スペース＝再生／停止、Esc＝すべて止める。音の鳴らし方：${player.mode === 'worklet' ? 'AudioWorklet（その場で計算）' : '代わりの方法（先に波形を作る。パラメータを変えると作り直す）'}`;
}

$('gate-btn').addEventListener('click', () => void ensureStarted());

function play(): void {
  void ensureStarted().then(() => {
    player.playMusic(selected, true);
    renderNow();
  });
}
function stop(): void {
  player.playMusic(null);
  meter = meter ? { ...meter, done: true } : null;
  renderNow();
}

document.querySelectorAll<HTMLButtonElement>('[data-bgm]').forEach((b) =>
  b.addEventListener('click', () => {
    selectBgm(b.dataset['bgm'] ?? 'title');
    play();
  }),
);
$('chip-gb').addEventListener('click', () => chooseChip('gb'));
$('chip-nes').addEventListener('click', () => chooseChip('nes'));
$('play').addEventListener('click', play);
$('stop').addEventListener('click', stop);
$('loop').addEventListener('click', (e) => {
  const btn = e.currentTarget as HTMLButtonElement;
  const on = btn.getAttribute('aria-pressed') !== 'true';
  btn.setAttribute('aria-pressed', String(on));
  btn.textContent = `ループ：${on ? 'あり' : 'なし（1周で止める）'}`;
  player.setParams({ loop: on });
});

document.querySelectorAll<HTMLButtonElement>('.meter').forEach((el) =>
  el.addEventListener('click', () => {
    const ch = el.dataset['ch'] as ChannelId;
    const muted = el.getAttribute('aria-pressed') !== 'true';
    el.setAttribute('aria-pressed', String(muted));
    player.setParams({ mutes: { ...player.params.mutes, [ch]: muted } });
    renderMeters();
  }),
);

const tempo = $<HTMLInputElement>('tempo');
tempo.addEventListener('input', () => {
  const v = Number(tempo.value) / 100;
  $('tempo-o').textContent = `×${v.toFixed(2)}`;
  player.setParams({ tempo: v });
});
const despair = $<HTMLInputElement>('despair');
despair.addEventListener('input', () => {
  $('despair-o').textContent = despair.value;
  player.setParams({ despair: Number(despair.value) / 100 });
});
$('night').addEventListener('click', (e) => {
  const btn = e.currentTarget as HTMLButtonElement;
  const on = btn.getAttribute('aria-pressed') !== 'true';
  btn.setAttribute('aria-pressed', String(on));
  btn.textContent = `夜：${on ? 'あり' : 'なし'}`;
  player.setParams({ night: on });
});
$('heart').addEventListener('click', (e) => {
  heartIndex = (heartIndex + 1) % HEART_STEPS.length;
  const btn = e.currentTarget as HTMLButtonElement;
  btn.textContent = `低い体力の心音：${HEART_LABEL[heartIndex] ?? ''}`;
  btn.setAttribute('aria-pressed', String(heartIndex > 0));
  void ensureStarted().then(() => player.setHeartbeat(HEART_STEPS[heartIndex] ?? 0));
});

const volBgm = $<HTMLInputElement>('vol-bgm');
const volSfx = $<HTMLInputElement>('vol-sfx');
const meterText = (v: number): string => '■'.repeat(v) + '□'.repeat(LEVEL_MAX - v);
function renderVolumes(): void {
  volBgm.value = String(player.settings.bgm);
  volSfx.value = String(player.settings.sfx);
  $('vol-bgm-o').textContent = String(player.settings.bgm);
  $('vol-sfx-o').textContent = String(player.settings.sfx);
  volBgm.title = meterText(player.settings.bgm);
  volSfx.title = meterText(player.settings.sfx);
  const mute = $('mute');
  mute.setAttribute('aria-pressed', String(player.settings.mute));
  mute.textContent = `ミュート：${player.settings.mute ? 'あり（音を消している）' : 'なし'}`;
}
volBgm.addEventListener('input', () => {
  player.setSettings({ bgm: Number(volBgm.value) });
  renderVolumes();
});
volSfx.addEventListener('input', () => {
  player.setSettings({ sfx: Number(volSfx.value) });
  renderVolumes();
});
volSfx.addEventListener('change', () => {
  if (lastSfx) player.playSfx(sfxKey(lastSfx));
});
$('mute').addEventListener('click', () => {
  player.setSettings({ mute: !player.settings.mute });
  renderVolumes();
});

const SETS: Record<SfxSet, { name: string; prefix: string; list: Record<string, SfxData> }> = {
  next: { name: '新しい案', prefix: NEXT_PREFIX, list: SFX_NEXT },
  game: { name: 'ゲームの音', prefix: '', list: SFX },
  v2: { name: '1つ前の音', prefix: V2_PREFIX, list: SFX_V2 },
  earlier: { name: '最初の音', prefix: EARLIER_PREFIX, list: SFX_EARLIER },
};
/** 選んだ組にその音がなければ、ゲームの音を鳴らす（新しい案と1つ前の音は、一部の音だけなので） */
const setFor = (id: string): (typeof SETS)[SfxSet] => ((sfxSet === 'next' || sfxSet === 'v2') && !SETS[sfxSet].list[id] ? SETS.game : SETS[sfxSet]);
const sfxData = (id: string): SfxData | undefined => setFor(id).list[id];
/** 選んだ組の効果音を鳴らすときのid */
const sfxKey = (id: string): string => setFor(id).prefix + id;

function playSfx(id: string): void {
  lastSfx = id;
  const data = sfxData(id);
  const set = setFor(id).name;
  $('sfx-now').textContent = data ? `【${set}】${data.id}「${data.title}」 使うチャンネル：${data.tracks.map((t) => CH_LABEL[t.ch]).join('・')}` : id;
  $('sfx-note').textContent = data?.note ?? '';
  $<HTMLButtonElement>('wav-sfx').disabled = !data;
  void ensureStarted().then(() => player.playSfx(sfxKey(id)));
}

document.querySelectorAll<HTMLButtonElement>('[data-sfx]').forEach((b) => b.addEventListener('click', () => playSfx(b.dataset['sfx'] ?? '')));

function chooseSet(next: SfxSet): void {
  sfxSet = next;
  for (const k of SET_IDS) document.getElementById(`set-${k}`)?.setAttribute('aria-pressed', String(k === sfxSet));
  // 新しい案・1つ前の音があるものに印を付ける
  document.querySelectorAll<HTMLButtonElement>('[data-sfx]').forEach((b) => {
    const has = (sfxSet === 'next' || sfxSet === 'v2') && !!SETS[sfxSet].list[b.dataset['sfx'] ?? ''];
    b.classList.toggle('new', has && sfxSet === 'next');
    b.classList.toggle('old', has && sfxSet === 'v2');
  });
  if (lastSfx) playSfx(lastSfx);
}
for (const k of SET_IDS) document.getElementById(`set-${k}`)?.addEventListener('click', () => chooseSet(k));
chooseSet(sfxSet);

const SR = 44100;
function offerWav(name: string, samples: Float32Array): void {
  const blob = new Blob([encodeWav(samples, SR)], { type: 'audio/wav' });
  const url = URL.createObjectURL(blob);
  const row = document.createElement('div');
  row.className = 'row';
  const audio = document.createElement('audio');
  audio.controls = true;
  audio.src = url;
  audio.preload = 'none';
  const a = document.createElement('a');
  a.href = url;
  a.download = name;
  a.className = 'btn';
  a.textContent = `保存：${name}`;
  a.style.textDecoration = 'none';
  row.append(audio, a);
  $('outs').prepend(row);
  a.click();
}

function exportLater(label: string, job: () => void): void {
  $('toast').textContent = `${label}を書き出している…`;
  window.setTimeout(() => {
    job();
    $('toast').textContent = `${label}を書き出した。保存されないときは、下の「保存」を押す（またはプレーヤーで聴く）。`;
  }, 30);
}

$('wav-bgm').addEventListener('click', () => {
  const data = BGM[selected];
  if (!data) return;
  exportLater(`BGM「${data.title}」`, () => {
    const p = { ...player.params, bgmGain: 1, sfxGain: 1 };
    const r = renderSong(data, SR, p);
    const tags = [p.chip === 'gb' ? 'gb' : '', p.tempo !== 1 ? `tempo${Math.round(p.tempo * 100)}` : '', p.despair > 0 ? `despair${Math.round(p.despair * 100)}` : '', p.night ? 'night' : '']
      .filter(Boolean)
      .join('_');
    offerWav(`${data.id}${tags ? `_${tags}` : ''}.wav`, withLoopPreview(r, SR));
  });
});
$('wav-sfx').addEventListener('click', () => {
  const data = lastSfx ? sfxData(lastSfx) : undefined;
  if (!data) return;
  exportLater(`効果音「${data.title}」`, () => offerWav(`${setFor(data.id).prefix}${data.id}.wav`, renderSfx(data, SR)));
});

document.addEventListener('keydown', (e) => {
  if (e.target instanceof HTMLInputElement) return;
  if (e.key === ' ') {
    e.preventDefault();
    if (meter && !meter.done && player.currentMusic) stop();
    else play();
  } else if (e.key === 'Escape') {
    stop();
    heartIndex = 0;
    $('heart').textContent = `低い体力の心音：${HEART_LABEL[0]}`;
    $('heart').setAttribute('aria-pressed', 'false');
    player.setHeartbeat(0);
  }
});

selectBgm('title');
chooseChip('gb');
renderVolumes();
renderMeters();

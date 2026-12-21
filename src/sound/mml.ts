/**
 * 楽譜の読み取り（純粋な関数）。1チャンネルぶんの文字列を、行（ロウ）ごとの出来事の列にする。
 * 「行」はトラッカー（ファミコン時代の作曲ソフト）と同じ時間の単位で、曲ごとに1行の長さ（フレーム数）を決める。
 *
 * 書き方（空白・改行・「|」は区切り。「;」から行の終わりまでは注釈）：
 *   c4 c#4 bb3     音の高さ（ドの4＝中央のド）
 *   n0〜n15        ノイズの高さ（15がいちばん高い）
 *   $kick          DPCMの録音を鳴らす（名前は dpcm.ts）
 *   :4             長さ（行数）。音・休みのうしろに付ける。書くと以後もその長さ
 *   r              休み（すぐ音を切る）
 *   =              音を離す（音色の「離したあと」の部分へ進む）
 *   -              直前の音をのばす
 *   @name          音色を変える
 *   v0〜v15        チャンネルの音量
 *   ~30,5          ビブラート（深さ セント, 速さ Hz）。~0 で止める
 *   p40            ポルタメント（1フレームに何セント動くか）。p0 で止める
 *   [ ... ]3       かっこの中を3回くり返す
 */

export type EventKind = 'note' | 'rest' | 'release';

export interface SeqEvent {
  /** 始まりの行 */
  row: number;
  kind: EventKind;
  /** 音：MIDIの音番号（ノイズは0〜15、DPCMは0） */
  pitch: number;
  /** DPCMの録音の名前 */
  sample?: string;
  inst: string;
  vol: number;
  vib: { depth: number; rate: number } | null;
  porta: number;
}

export interface ParsedTrack {
  events: SeqEvent[];
  rows: number;
}

export type TrackKind = 'tone' | 'noise' | 'dpcm';

const NOTE_BASE: Record<string, number> = { c: 0, d: 2, e: 4, f: 5, g: 7, a: 9, b: 11 };
const NOTE = /^([a-g])(#|b)?(-?\d)(?::(\d+))?$/;
const NOISE = /^n(\d{1,2})(?::(\d+))?$/;
const DPCM = /^\$([a-z][a-z0-9]*)(?::(\d+))?$/;
const PLAIN = /^([r=-])(?::(\d+))?$/;

/** 「[ ... ]n」のくり返しを開く */
export function expandRepeats(tokens: string[]): string[] {
  const out: string[] = [];
  let i = 0;
  const walk = (): string[] => {
    const acc: string[] = [];
    while (i < tokens.length) {
      const t = tokens[i++] as string;
      if (t === '[') acc.push(...walk());
      else if (/^\]\d*$/.test(t)) {
        const n = t.length > 1 ? Number(t.slice(1)) : 2;
        const body = [...acc];
        acc.length = 0;
        for (let k = 0; k < n; k++) acc.push(...body);
        return acc;
      } else acc.push(t);
    }
    return acc;
  };
  while (i < tokens.length) out.push(...walk());
  return out;
}

export function tokenize(text: string): string[] {
  const noComments = text
    .split('\n')
    .map((line) => line.replace(/;.*$/, ''))
    .join(' ');
  return noComments
    .replace(/\[/g, ' [ ')
    .replace(/\](\d*)/g, ' ]$1 ')
    .split(/[\s|]+/)
    .filter((t) => t.length > 0);
}

export function noteToMidi(name: string, accidental: string | undefined, octave: number): number {
  const acc = accidental === '#' ? 1 : accidental === 'b' ? -1 : 0;
  return (octave + 1) * 12 + (NOTE_BASE[name] ?? 0) + acc;
}

export function parseTrack(text: string, kind: TrackKind, defaultInst: string): ParsedTrack {
  const events: SeqEvent[] = [];
  let row = 0;
  let len = 4;
  let inst = defaultInst;
  let vol = 15;
  let vib: SeqEvent['vib'] = null;
  let porta = 0;
  const takeLen = (s: string | undefined, raw: string): void => {
    if (s === undefined) return;
    const n = Number(s);
    if (!Number.isInteger(n) || n < 1) throw new Error(`長さは1以上：${raw}`);
    len = n;
  };
  const push = (k: EventKind, pitch: number, sample?: string): void => {
    const ev: SeqEvent = { row, kind: k, pitch, inst, vol, vib, porta };
    if (sample !== undefined) ev.sample = sample;
    events.push(ev);
  };
  for (const raw of expandRepeats(tokenize(text))) {
    let m: RegExpExecArray | null;
    if ((m = /^@([A-Za-z0-9_]+)$/.exec(raw))) {
      inst = m[1] as string;
      continue;
    }
    if ((m = /^v(\d+)$/.exec(raw))) {
      vol = Number(m[1]);
      if (vol > 15) throw new Error(`音量は0〜15：${raw}`);
      continue;
    }
    if ((m = /^~(\d+)(?:,(\d+(?:\.\d+)?))?$/.exec(raw))) {
      const depth = Number(m[1]);
      vib = depth === 0 ? null : { depth, rate: Number(m[2] ?? 5) };
      continue;
    }
    if ((m = /^p(\d+)$/.exec(raw))) {
      porta = Number(m[1]);
      continue;
    }
    if ((m = PLAIN.exec(raw))) {
      takeLen(m[2], raw);
      if (m[1] === 'r') push('rest', 0);
      else if (m[1] === '=') push('release', 0);
      else if (events.length === 0) throw new Error('「-」の前に音がない');
      row += len;
      continue;
    }
    if (kind === 'tone' && (m = NOTE.exec(raw))) {
      takeLen(m[4], raw);
      push('note', noteToMidi(m[1] as string, m[2], Number(m[3])));
      row += len;
      continue;
    }
    if (kind === 'noise' && (m = NOISE.exec(raw))) {
      const n = Number(m[1]);
      if (n > 15) throw new Error(`ノイズの高さは0〜15：${raw}`);
      takeLen(m[2], raw);
      push('note', n);
      row += len;
      continue;
    }
    if (kind === 'dpcm' && (m = DPCM.exec(raw))) {
      takeLen(m[2], raw);
      push('note', 0, m[1]);
      row += len;
      continue;
    }
    throw new Error(`読めない記号：${raw}（${kind}）`);
  }
  return { events, rows: row };
}

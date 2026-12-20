/** 曲の波形づくりを、画面の動きを止めないように裏で行う */
import { SONGS, type SongId } from './songs';
import { renderSong } from './synth';

interface Scope {
  onmessage: ((e: MessageEvent<{ id: SongId; rate: number }>) => void) | null;
  postMessage(message: unknown, transfer: Transferable[]): void;
}
const scope = self as unknown as Scope;

scope.onmessage = (e) => {
  const data = renderSong(SONGS[e.data.id], e.data.rate);
  scope.postMessage({ id: e.data.id, data }, [data.buffer]);
};

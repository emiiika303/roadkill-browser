import { describe, expect, it } from 'vitest';
import { CONTENT } from '../../src/core/content';
import { kanaHtml, profileHtml, quoteHtml } from '../../src/ui/profile';

describe('操作キャラの名前・ひと言・プロフィール', () => {
  it('フリガナは名前と別の行に、カタカナで出す', () => {
    for (const ch of CONTENT.characters) {
      expect(kanaHtml(ch)).toMatch(/^<div class="ch-kana">[ァ-ヶー]+ [ァ-ヶー]+<\/div>$/);
      expect(kanaHtml(ch)).not.toContain(ch.name);
    }
  });
  it('ひと言は全員ちがい、「」を1組だけ付ける', () => {
    expect(new Set(CONTENT.characters.map((ch) => ch.quote.join(''))).size).toBe(CONTENT.characters.length);
    for (const ch of CONTENT.characters) expect(quoteHtml(ch).match(/[「」]/g)).toHaveLength(2);
  });
  it('プロフィールは段落に分け、別の行に出す年齢を繰り返さない', () => {
    for (const ch of CONTENT.characters) {
      expect(profileHtml(ch).match(/<p>/g)).toHaveLength(ch.profile.split('\n').length);
      expect(ch.profile).not.toContain(`${ch.age}歳`);
    }
  });
});

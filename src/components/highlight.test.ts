import { describe, expect, it } from 'vitest';
import { highlight } from './highlight';

const kinds = (line: string) =>
  highlight(line)
    .filter((t) => t.text.trim())
    .map((t) => `${t.kind}:${t.text}`);

describe('highlight', () => {
  it('round-trips the original text', () => {
    const line = 'try { ship(); } catch { /* ¯\\_(ツ)_/¯ */ }';
    expect(highlight(line).map((t) => t.text).join('')).toBe(line);
  });

  it('classifies keywords, calls, strings and comments', () => {
    expect(kinds('const answer = await ai.generate("make it work");')).toEqual([
      'kw:const', 'plain:answer', 'punct:=', 'kw:await', 'plain:ai', 'punct:.', 'fn:generate',
      'punct:(', 'str:"make it work"', 'punct:)', 'punct:;',
    ]);
    expect(kinds('SELECT * FROM users; -- yolo')).toContain('com:-- yolo');
    expect(kinds('git push --force origin main')).toContain('flag:--force');
  });
});

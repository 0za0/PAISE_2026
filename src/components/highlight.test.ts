import { describe, expect, it } from 'vitest';
import { highlight } from './highlight';
import { fc } from '../../tests/helpers/fc';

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

describe('highlight · edge cases', () => {
  it('returns no tokens for an empty line', () => {
    expect(highlight('')).toEqual([]);
  });

  it('treats "# " as a shell comment and keeps hyphenated words together', () => {
    expect(kinds('kubectl delete pod --all  # quick restart')).toContain('com:# quick restart');
    expect(kinds('npm install left-pad --save')).toContain('plain:left-pad');
  });

  it('classifies capitalised identifiers as types and member access as props', () => {
    expect(kinds('export default class AbstractSingletonFactoryBean {}')).toContain('type:AbstractSingletonFactoryBean');
    expect(kinds('while (!coffee.empty) code();')).toEqual(
      expect.arrayContaining(['prop:empty', 'fn:code', 'kw:while']),
    );
  });

  it('never loses or alters characters, for any input (property)', () => {
    fc.assert(
      fc.property(fc.string({ unit: 'grapheme' }), (line) => {
        expect(highlight(line).map((t) => t.text).join('')).toBe(line);
      }),
    );
  });
});

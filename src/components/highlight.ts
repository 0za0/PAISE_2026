/** Tiny, purpose-built highlighter for the editor's fake code lines. */
export type TokenKind = 'kw' | 'str' | 'num' | 'com' | 'fn' | 'type' | 'prop' | 'flag' | 'punct' | 'plain';
export interface Token {
  text: string;
  kind: TokenKind;
}

const KEYWORDS = new Set([
  'const', 'let', 'function', 'return', 'if', 'while', 'try', 'catch', 'import', 'from',
  'export', 'default', 'class', 'await', 'new', 'true', 'false', 'undefined', 'SELECT', 'FROM',
]);

const PATTERN =
  /(\/\/.*$|--\s.*$|#\s.*$|\/\*.*?\*\/)|("[^"]*")|(\b\d+\b)|(--?[a-z][\w-]*)|([A-Za-z_$][\w$-]*)|(\s+)|(.)/g;

export function highlight(line: string): Token[] {
  const tokens: Token[] = [];
  let previous = '';
  for (const m of line.matchAll(PATTERN)) {
    const [text, comment, str, num, flag, word] = m;
    let kind: TokenKind = 'plain';
    if (comment) kind = 'com';
    else if (str) kind = 'str';
    else if (num) kind = 'num';
    else if (flag) kind = 'flag';
    else if (word) {
      const rest = line.slice((m.index ?? 0) + text.length);
      if (KEYWORDS.has(word)) kind = 'kw';
      else if (previous === '.') kind = /^\s*\(/.test(rest) ? 'fn' : 'prop';
      else if (/^\s*\(/.test(rest)) kind = 'fn';
      else if (/^[A-Z]/.test(word)) kind = 'type';
    } else if (/^[{}()[\];,.=<>!?|&%*+:]$/.test(text)) kind = 'punct';
    tokens.push({ text, kind });
    if (text.trim()) previous = text;
  }
  return tokens;
}

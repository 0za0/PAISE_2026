import { FileCode2, Keyboard } from 'lucide-react';
import { memo, useCallback, useState, type KeyboardEvent, type MouseEvent } from 'react';
import { formatNumber } from '../game/format';
import { highlight } from './highlight';

const SNIPPETS = [
  'const answer = await ai.generate("make it work");',
  'if (prod.isDown()) blame(dns);',
  '// TODO: remove before Friday deploy',
  'function isEven(n) { return n % 2 === 0 || false; }',
  'npm install left-pad --save',
  'try { ship(); } catch { /* ¯\\_(ツ)_/¯ */ }',
  'SELECT * FROM users; -- yolo',
  'git push --force origin main',
  'const config = { ...config, ...config };',
  'export default class AbstractSingletonFactoryBean {}',
  'while (!coffee.empty) code();',
  'assert(tests.length === 0); // fast CI',
  'kubectl delete pod --all  # quick restart',
  'let x = x ?? x || undefined;',
  'console.log("here");',
  'console.log("here 2");',
  'return true; // works on my machine',
  'import { everything } from "node_modules";',
];

const HIGHLIGHTED = SNIPPETS.map(highlight);
const VISIBLE_LINES = 16;

interface Particle {
  id: number;
  x: number;
  y: number;
  text: string;
}

let nextParticleId = 0;

/** Code lines only change on click, so they are memoised away from the 10 Hz tick. */
const CodeLines = memo(function CodeLines({ clicks }: { clicks: number }) {
  const firstLine = Math.max(0, clicks - VISIBLE_LINES);
  const lines = Array.from({ length: clicks - firstLine }, (_, i) => firstLine + i);
  return (
    <code className="code" aria-hidden>
      {lines.length === 0 && (
        <span className="code-line code-placeholder">
          <span className="gutter" />
          <span className="code-text">// Klick in den Editor, um deine erste Zeile zu schreiben</span>
        </span>
      )}
      {lines.map((n) => (
        <span key={n} className={`code-line ${n === clicks - 1 ? 'is-new' : ''}`}>
          <span className="gutter">{n + 1}</span>
          <span className="code-text">
            {HIGHLIGHTED[n % HIGHLIGHTED.length]!.map((t, i) => (
              <span key={i} className={`tk-${t.kind}`}>
                {t.text}
              </span>
            ))}
          </span>
        </span>
      ))}
      <span className="code-line is-current">
        <span className="gutter">{clicks + 1}</span>
        <span className="code-text">
          <span className="cursor" />
        </span>
      </span>
    </code>
  );
});

export function Editor({
  clicks,
  power,
  onWrite,
}: {
  clicks: number;
  power: number;
  onWrite: () => void;
}) {
  const [particles, setParticles] = useState<Particle[]>([]);

  const handleClick = useCallback(
    (event: MouseEvent<HTMLButtonElement>) => {
      onWrite();
      const rect = event.currentTarget.getBoundingClientRect();
      // Keyboard activation has no pointer position (detail === 0): use the centre.
      const fromPointer = event.detail > 0;
      const particle: Particle = {
        id: nextParticleId++,
        x: fromPointer ? event.clientX - rect.left : rect.width / 2,
        y: fromPointer ? event.clientY - rect.top : rect.height / 2,
        text: `+${formatNumber(power)}`,
      };
      setParticles((current) => [...current.slice(-20), particle]);
    },
    [onWrite, power],
  );

  // Holding Enter/Space must not auto-click.
  const handleKeyDown = (event: KeyboardEvent<HTMLButtonElement>) => {
    if (event.repeat) event.preventDefault();
  };

  return (
    <section className="window" aria-label="Editor">
      <div className="window-bar">
        <span className="window-dots" aria-hidden>
          <i />
          <i />
          <i />
        </span>
        <div className="window-tabs">
          <span className="window-tab is-active">
            <FileCode2 size={13} aria-hidden /> main.ts
          </span>
          <span className="window-tab">
            <FileCode2 size={13} aria-hidden /> legacy_final_v2.js
          </span>
        </div>
        <span className="window-meta">TypeScript</span>
      </div>
      <button type="button" className="editor" onClick={handleClick} onKeyDown={handleKeyDown}>
        <span className="sr-only">Code schreiben (+{formatNumber(power)} Tokens)</span>
        <CodeLines clicks={clicks} />
        <span className="editor-cta" aria-hidden>
          <Keyboard size={16} />
          Klicken, um Code zu schreiben
          <span className="editor-cta-value">+{formatNumber(power)}</span>
        </span>
        {particles.map((p) => (
          <span
            key={p.id}
            className="particle"
            style={{ left: p.x, top: p.y }}
            aria-hidden
            onAnimationEnd={(e) => {
              if (e.target === e.currentTarget) setParticles((current) => current.filter((c) => c.id !== p.id));
            }}
          >
            <span className="particle-ring" />
            <span className="particle-text">{p.text}</span>
          </span>
        ))}
      </button>
    </section>
  );
}

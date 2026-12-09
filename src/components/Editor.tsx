import { useCallback, useState, type KeyboardEvent, type MouseEvent } from 'react';
import { formatNumber } from '../game/format';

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

const VISIBLE_LINES = 14;

interface Particle {
  id: number;
  x: number;
  y: number;
  text: string;
}

let nextParticleId = 0;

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

  const firstLine = Math.max(0, clicks - VISIBLE_LINES);
  const lines = Array.from({ length: clicks - firstLine }, (_, i) => firstLine + i);

  return (
    <section className="panel editor-panel" aria-labelledby="editor-title">
      <div className="panel-tabs">
        <span id="editor-title" className="tab tab-active">main.ts</span>
        <span className="tab-hint">Klicke, um Code zu schreiben</span>
      </div>
      <button type="button" className="editor" onClick={handleClick} onKeyDown={handleKeyDown}>
        <span className="sr-only">Code schreiben (+{formatNumber(power)} Tokens)</span>
        <code className="editor-code" aria-hidden>
          {lines.length === 0 && (
            <span className="code-line code-placeholder">
              <span className="line-no" />
              <span>// Klick hier, um deine erste Zeile Code zu schreiben</span>
            </span>
          )}
          {lines.map((n) => (
            <span key={n} className="code-line">
              <span className="line-no">{n + 1}</span>
              <span>{SNIPPETS[n % SNIPPETS.length]}</span>
            </span>
          ))}
          <span className="code-line">
            <span className="line-no">{clicks + 1}</span>
            <span className="cursor" />
          </span>
        </code>
        {particles.map((p) => (
          <span
            key={p.id}
            className="particle"
            style={{ left: p.x, top: p.y }}
            aria-hidden
            onAnimationEnd={() => setParticles((current) => current.filter((c) => c.id !== p.id))}
          >
            {p.text}
          </span>
        ))}
      </button>
    </section>
  );
}

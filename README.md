# Project Software Engineer Simulator (Game)

Ein browserbasiertes Idle-/Clicker-Spiel im Stil von Cookie Clicker. Der Spieler baut sich als Software Engineer ein immer stärker automatisiertes Entwicklungsteam auf: vom Praktikanten bis zum KI-Copiloten. Jede Automatisierung hat einen Preis, nämlich Tech Debt.

Der Spieler klickt, um Code zu schreiben, und verdient dafür Tokens (die Spielwährung). Mit Tokens kauft er Generatoren (Praktikant, Junior Dev, Senior Dev, KI-Copilot). Diese produzieren automatisch Tokens pro Sekunde (TPS).

Anders als bei klassischen Clickern erzeugen Generatoren einen Nebeneffekt: Tech Debt. Steigt die Debt, sinkt die Produktion. Der Spieler muss also ständig abwägen: noch schneller wachsen oder einen Refactoring Sprint einlegen, der die Debt abbaut, aber kurzfristig Produktion kostet.

Zielgruppe: ITler, Nerds


Projektziel

Innerhalb des Semesters entsteht ein spielbares Browser-Spiel (MVP), das den kompletten Kernloop abdeckt: Klicken → Generatoren kaufen → Tech Debt entsteht → Refactoring → Spielstand bleibt erhalten. 

Weitere Mechaniken (Incidents, Energie, Achievements, Prestige …) sind priorisiert und werden nur bei verbleibender Zeit umgesetzt.


## Entwicklung

Voraussetzung: Node.js 22.12+.

```bash
npm install
npm run dev      # Entwicklungsserver auf http://localhost:5173
npm test         # Unit-, Komponenten- und Integrationstests (Vitest)
npm run test:coverage   # mit Coverage-Report und Schwellen
npm run test:e2e        # MVP-Anwendungsfall im Browser (Playwright, einmalig: npm run test:e2e:install)
npm run test:mutation   # Mutation Testing (StrykerJS)
npm run build    # Typecheck + Produktions-Build nach dist/
```

Struktur:

- `src/game/config.ts`: alle Balancing-Werte (Generatoren, Upgrades, Debt-Schwellen, Achievements)
- `src/game/engine.ts`: reine Spiellogik ohne UI, mit Zeit als Parameter (testbar)
- `src/game/persistence.ts`: versionierter Spielstand in `localStorage` inkl. Validierung
- `src/game/useGame.ts`: React-Controller (Tick, Autosave, Offline-Fortschritt)
- `src/components/`: UI

Teststrategie, Ergebnisse und Metriken: [`docs/testing.md`](docs/testing.md), AI-Code-Review: [`docs/code-review.md`](docs/code-review.md), behobene Fehler: [`docs/bug-fixes.md`](docs/bug-fixes.md).

## Hosting

Statisch auf Cloudflare Workers (Free Plan, 0 €). Anleitung: [`docs/deployment.md`](docs/deployment.md).


# Testing – Software Engineer Simulator (Phase 4)

Stand: 21.12.2026 · Branch `mvp`

Verwandte Dokumente: [Code Review](code-review.md) · [Bug Fixes](bug-fixes.md) · Anforderungen: [mvp.md](mvp.md), [software-engineer-simulator.md](software-engineer-simulator.md)

## 1. Ausführen

Voraussetzung: Node.js ≥ 22.12, `npm ci`. Für E2E einmalig `npm run test:e2e:install` (lädt Chromium).

| Befehl | Inhalt | Dauer (lokal) |
| --- | --- | --- |
| `npm test` | alle Vitest-Tests (Unit, Komponenten, Integration) | ~2,5 s |
| `npm run test:unit` / `npm run test:dom` | nur Node- bzw. jsdom-Projekt | |
| `npm run test:coverage` | Vitest + Coverage-Report (`coverage/index.html`), bricht bei Unterschreiten der Schwellen ab | ~3 s |
| `npm run test:e2e` | Playwright gegen den Produktions-Build (`vite preview`) in Chromium | ~6 s |
| `npm run test:mutation` | StrykerJS Mutation Testing (`reports/mutation/index.html`) | ~1–2 min |
| `npm run test:all` | Typecheck + Coverage + E2E | |

CI (`.github/workflows/ci.yml`): Typecheck → Tests mit Coverage-Schwellen → Build → E2E; Mutation Testing bei Pull Requests.

## 2. Teststrategie

### Grundsatz: Testpyramide entlang der Architektur

Die Architektur (ADR 001) trennt reine Spiellogik (`engine.ts`, `persistence.ts`, `format.ts`) von React. Daraus folgt die Gewichtung:

| Ebene | Was | Werkzeug | Umgebung | Anteil |
| --- | --- | --- | --- | --- |
| Unit | Engine, Persistenz, Formatierung, Konfiguration, Highlighter | Vitest | Node | ~78 % (190 Tests) |
| Property-based | Invarianten über hunderte Zufallseingaben | fast-check (fester Seed) | Node | 13 Properties |
| Komponenten | einzelne UI-Komponenten mit Zuständen | Testing Library + user-event | jsdom | ~35 Tests |
| Integration | Zusammenspiel mehrerer echter Module | Vitest + Testing Library | Node / jsdom | 22 Tests (3 Suiten) |
| End-to-End | MVP-Anwendungsfall im echten Browser, Produktions-Build | Playwright (Clock API) | Chromium | 4 Tests |

Begründung: Die Geschäftsregeln (Preise, TPS, Debt-Schwellen, Refactoring, Offline-Cap, Validierung) sind die Stellen mit dem höchsten Fehlerrisiko und lassen sich als reine Funktionen schnell, isoliert und deterministisch testen. UI und Browser-APIs werden über wenige, dafür realistische Integrations- und E2E-Tests abgesichert.

### Requirements-Based Testing

Jeder Test ist über seinen Namen einer User Story zugeordnet (`describe('US-03 · …')`), sodass `npx vitest run -t "US-03"` alle Tests einer Story ausführt. Zuordnung der Abnahmekriterien aus `docs/mvp.md`:

| Abnahmekriterium / Anforderung | Tests |
| --- | --- |
| US-01: Klick gibt Tokens, 3 Klick-Upgrades (+1, ×2, ×2) | `engine.test.ts`, `engine.edge.test.ts` (US-01), `config.test.ts`, `Editor.test.tsx`, `Shops.test.tsx` |
| US-02: 5 Generatoren, Preis × 1,15^n, TPS-Anteil pro Generator | `engine.test.ts`, `engine.edge.test.ts` (Preisfolge 15, 18, 20, 23, 27, 31 von Hand berechnet), `engine.property.test.ts` (Preise streng monoton), `Shops.test.tsx` |
| US-03: Schwellen 100/500/2000 → −10/−25/−50 %, Refactoring −50 % Debt, 30 s halbe Produktion, 2 min Cooldown | `engine.test.ts`, `engine.edge.test.ts` (Grenzwerte 99,999/100/499,999/500 …), `config.test.ts`, `DebtPanel.test.tsx` |
| US-10: Autosave 10 s + beim Schließen, Offline-Fortschritt max. 8 h ohne Debt, versionierter Spielstand, 5 Achievements | `persistence*.test.ts`, `engine*.test.ts` (Offline), `useGame.test.tsx`, `Toasts.test.tsx`, `NoticeDialog.test.tsx` |
| „Tokens, TPS und Debt sind jederzeit sichtbar und korrekt berechnet“ | `mvp-use-case.test.tsx` (liest Werte aus der UI und vergleicht mit Handrechnung) |
| „Nach einem Neustart ist der Spielstand vollständig da, Offline-Fortschritt wird angezeigt“ | `save-load-cycle.test.ts`, `mvp-use-case.test.tsx`, `e2e/mvp.spec.ts` |
| „Spiellogik (Tick, Preise, Debt-Malus, Offline-Berechnung) ist mit Unit-Tests abgedeckt“ | `src/game/*.test.ts` (Coverage 100 %, Mutation Score 93 %) |
| Qualitätsziel Robustheit: „Ein beschädigter oder alter Spielstand führt nicht zum Absturz“ | `persistence.test.ts`, `persistence.property.test.ts` (Fuzzing), `useGame.test.tsx`, E2E „corrupt save“ |

Nicht automatisiert testbar sind die rein subjektiven Kriterien („versteht ohne Erklärung“, „Debt wird als interessante Entscheidung wahrgenommen“). Sie werden über Testspieler geprüft (siehe `mvp.md`, Erfolgsmessung).

### Unabhängige Validierung (gegen „AI testet AI“)

Damit Tests nicht dieselben Annahmen wie der (AI-unterstützt geschriebene) Code reproduzieren, nutzen wir drei unabhängige Orakel:

1. **Spezifikation statt Implementierung:** `config.test.ts` enthält die Werte aus den Tabellen in `mvp.md` von Hand abgetippt, nicht aus `config.ts` importiert. Erwartete Zahlen in Engine-Tests sind in Kommentaren von Hand hergeleitet (z. B. 180 700 Tokens beim Überschreiten aller drei Schwellen in einem Aufruf).
2. **Invarianten statt Beispiele:** Property-based Tests prüfen Eigenschaften, die aus den Anforderungen folgen und die man ohne Kenntnis der Implementierung formulieren kann: „zwei kurze `advance()`-Aufrufe = ein langer“, „Zeit vorwärts verringert nie Tokens/Debt“, „Produktion liegt zwischen 25 % und 100 % von Roh-TPS × Zeit“, „Offline nie mehr als 8 h und nie Debt“, „jeder erreichbare Zustand übersteht Speichern/Laden unverändert“, „`parseSave` stürzt bei keiner Eingabe ab und liefert nie NaN/negative Werte“.
3. **Mutation Testing:** misst, ob die Assertions Fehler wirklich erkennen (Abschnitt 5).

### Positive, negative und Grenzfälle

- **Negativ:** zu wenig Tokens (auch exakt 1 Token zu wenig), unbekannte IDs inklusive Prototyp-Schlüssel (`constructor`, `__proto__`), Refactoring ohne Debt / während Sprint / im Cooldown, deaktivierte Buttons, blockierter oder voller `localStorage`, korrupte/neuere/manipulierte Spielstände, Uhr zurückgestellt.
- **Grenzwerte:** genau der Preis, Debt genau auf und knapp unter jeder Schwelle, Sprint-Ende und Cooldown-Ende ±1 ms, Offline-Zeit genau 8 h und 8 h + 1 ms, 0 ms vergangen, Preis-Overflow zu `Infinity`, `NaN`/`±Infinity` in der Formatierung, 1e999 im JSON.

### Reproduzierbarkeit

- Keine Tests lesen die echte Uhr: feste Epoche `T0` (`tests/helpers/fixtures.ts`), `vi.useFakeTimers` bzw. Playwright `page.clock` (pausiert).
- fast-check mit festem Seed (`20261221`). Andere Eingaben mit `FC_SEED=<n> npm test`; bei Fehlern gibt fast-check Seed und Pfad zum exakten Nachspielen aus.
- `TZ=UTC` in der Vitest-Konfiguration, Playwright mit `locale: de-DE`, `timezoneId: UTC`. Geprüft: Suite grün unter `TZ=Pacific/Kiritimati LANG=en_US`.
- Jeder DOM-Test startet mit leerem `localStorage`; Playwright mit frischem Browser-Kontext; keine Retries (flaky = Fehler).
- Wiederholungsläufe: Vitest 3×, Playwright `--repeat-each=10` (40/40) ohne Ausfall.

## 3. Testumfang

| Datei | Ebene | Tests | Inhalt |
| --- | --- | --- | --- |
| `src/game/engine.test.ts` | Unit | 21 | Kernregeln (bestehend, Story-IDs ergänzt) |
| `src/game/engine.edge.test.ts` | Unit | 44 | Grenzfälle, ungültige Eingaben, Uhrsprünge |
| `src/game/engine.property.test.ts` | Property | 8 | Simulations-Invarianten, zufällige Spielsessions |
| `src/game/config.test.ts` | Unit (Spec-Orakel) | 18 | Balancing-Werte = `mvp.md` |
| `src/game/persistence.test.ts` | Unit | 33 | Speichern/Laden, Validierung, Fehlermeldungen |
| `src/game/persistence.property.test.ts` | Property | 4 | Fuzzing von `parseSave` |
| `src/game/format.test.ts` | Unit | 51 | Zahlen-/Prozent-/Dauerformat inkl. NaN/∞ |
| `src/components/highlight.test.ts` | Unit + Property | 6 | Syntax-Highlighter, verlustfreie Zerlegung |
| `src/components/*.test.tsx` | Komponente | 35 | Editor, DebtPanel, Shops, Toasts, NoticeDialog |
| `tests/integration/save-load-cycle.test.ts` | **Integration IT-1** | 5 | Engine + Persistenz + Storage: Spielen → Schließen → Öffnen |
| `tests/integration/useGame.test.tsx` | **Integration IT-2** | 13 | Controller + Engine + Persistenz + echter jsdom-`localStorage` + Timer |
| `tests/integration/mvp-use-case.test.tsx` | **Integration IT-3** | 4 | **Vollständiger MVP-Anwendungsfall** über `<App/>` |
| `e2e/mvp.spec.ts` | **E2E** | 4 | MVP-Anwendungsfall, Autosave, korrupter Spielstand, Partikel-Animation in Chromium |

**Gesamt: 242 Vitest-Tests + 4 Playwright-Tests.**

Der vollständige MVP-Anwendungsfall (IT-3 und E2E-1): neuer Spieler klickt 15× → kauft Praktikant → Tab läuft 3 h → Debt 108 („Code Smells“, −10 %) → kauft Junior Dev und Tastatur → Refactoring Sprint (Debt 54, TPS halbiert, Button gesperrt) → Tab wird geschlossen → 2 h später geöffnet → Dialog „Willkommen zurück!“ mit 7 903 Tokens (von Hand berechnet: 1,1 × 0,5 × 30 s + 1,1 × 7 170 s) → Upgrades, Generatoren, Achievements, Debt unverändert, Cooldown abgelaufen.

Bewusst nicht getestet: reine Darstellung (Farben, CSS-Layout), `main.tsx`, `theme.ts`-Icons; Sound/Animationen außer dem Klick-Feedback; Mehr-Tab-Betrieb (bekannte Einschränkung, siehe Code Review R-03).

## 4. Werkzeuge

| Werkzeug | Zweck | Warum |
| --- | --- | --- |
| Vitest 5 (Projekte `unit`/`dom`) | Testrunner | bereits im Stack, nutzt die Vite-Konfiguration, sehr schnell |
| @vitest/coverage-v8 | Coverage mit Schwellen | kein Instrumentierungs-Build nötig |
| jsdom + Testing Library + user-event + jest-dom | Komponenten-/Integrationstests | testet über Rollen/Accessible Names wie ein Nutzer, nicht über Implementierungsdetails |
| fast-check | Property-based Testing | unabhängiges Orakel, findet Eingaben, an die niemand denkt |
| Playwright (Chromium, Clock API) | E2E gegen Produktions-Build | echter `localStorage`, echtes `<dialog>`, echte CSS-Animationen; deterministische Zeit |
| StrykerJS (+ vitest-runner) | Mutation Testing | misst Assertion-Qualität statt nur ausgeführter Zeilen |

Hinweis zu Hilfsmitteln in `tests/setup/dom.ts`: jsdom kennt kein `<dialog>` (Polyfill) und Testing Library treibt Vitest-Fake-Timer nur mit einem `jest`-Shim (siehe T-04).

## 5. Ergebnisse und Qualitätsmetriken

### Testergebnis

242/242 Vitest-Tests und 4/4 E2E-Tests grün, Typecheck grün, Build grün.

### Coverage (`npm run test:coverage`, V8)

| Bereich | Statements | Branches | Functions | Lines |
| --- | --- | --- | --- | --- |
| **Gesamt** | **98,85 %** | **94,92 %** | **97,81 %** | **99,76 %** |
| `src/game/engine.ts`, `persistence.ts`, `format.ts` | 100 % | 100 % | 100 % | 100 % |
| `src/game/useGame.ts` | 100 % | 95,5 % | 100 % | 100 % |
| `src/components/*` | 85–100 % | 75–100 % | 75–100 % | 95–100 % |

Schwellen in `vite.config.ts` (CI bricht ab): `src/game/**` ≥ 95 % Lines / 90 % Branches, gesamt ≥ 85 % / 80 %. Sie liegen bewusst unter den Ist-Werten: Sie sollen Regressionen erkennen, nicht zum „Coverage-Polieren“ verleiten.

Verbleibende Lücken: `Editor.tsx` (Partikel-Entfernung, in jsdom nicht testbar, durch E2E abgedeckt), `StatusBar.tsx` (Uhrzeitanzeige nach erfolgreichem Speichern), `config.ts` (`?? Infinity`-Fallback bei leerer Schwellenliste, unerreichbar).

### Mutation Score (`npm run test:mutation`, engine/persistence/format)

| Lauf | Score | Killed | Survived | Bemerkung |
| --- | --- | --- | --- | --- |
| 1 (vor Verbesserung) | 90,25 % | 435 | 47 | Coverage zu diesem Zeitpunkt bereits ~100 % |
| 2 (nach M-01 bis M-03) | **92,96 %** | 449 | 29 | alle 29 Überlebenden manuell als äquivalent bewertet |

Was die Überlebenden zeigten:

- **M-01 (`engine.ts:224`):** Der Test „Uhr zurückgestellt“ prüfte nur Tokens. Man konnte den ganzen Zweig `elapsedMs <= 0` löschen, ohne dass ein Test fehlschlug, obwohl der Bericht dann negative Zeiten enthielt. → Assertion auf den vollständigen Bericht und `lastSimulatedAt` ergänzt.
- **M-02 (`persistence.ts:125–145`):** Tests prüften nur `ok: false`, nicht die Fehlermeldung, die im Dialog angezeigt wird. Ein Spielstand mit `schemaVersion: 0` hätte als „aus einer neueren Version (v0)“ gemeldet werden können. → exakte Meldungen getestet.
- **M-03 (`format.ts:1`):** Suffixe `Qa`…`No` waren ungetestet. → alle Stufen getestet.
- **Äquivalente Mutanten (nicht tötbar):** Schleifen-Guard in `advance()` (defensiver, nie erreichter Code), `rate > 0` → `rate >= 0` (Division durch 0 ergibt `Infinity`, das nie ein Segment teilt), `abs < 1` → `abs <= 1` (identische Ausgabe), Suffix `'K'` (toter Code: Werte unter 1 Mio. werden ausgeschrieben), entferntes `?.` innerhalb von `try/catch`.

### Interpretation: Coverage ≠ Qualität

- Zum Zeitpunkt von Lauf 1 hatte `engine.ts` 100 % Line- und Branch-Coverage, trotzdem überlebten 21 Mutanten. Mindestens einer davon (M-01) war eine echte Testlücke. Coverage zeigt nur, dass Code *ausgeführt* wurde, nicht, dass ein falsches Ergebnis *bemerkt* würde.
- Die Prototyp-Schlüssel-Bugs (B-01) lagen in Zeilen mit 100 % Coverage: Der bestehende Test nutzte die ID `'nope'` und ging damit am Fehler vorbei.
- Die Property-Tests mit **gezielten** Generatoren fanden B-03/B-04 selbstständig (Gegenprüfung durch Zurücksetzen des Fixes). Die Properties mit **beliebigem** JSON fanden nichts: Zufallsdokumente haben fast nie die Form eines Spielstands. Fuzzing braucht Domänenwissen.
- Hohe Metriken sagen nichts über die subjektiven Ziele (Spielspaß, Verständlichkeit). Dafür bleiben Testspieler nötig.

## 6. Kritische Bewertung AI-generierter Tests

Die Tests wurden mit AI-Unterstützung (Claude Code, Opus 5.5) generiert und anschließend geprüft. Fehler in AI-generierten Tests:

| ID | Problem im AI-generierten Test | Ursache | Korrektur |
| --- | --- | --- | --- |
| T-01 | Integrationstest kaufte mit 60 Klick-Tokens zwei Praktikanten (33) **und** die Tastatur (50) | Rechenfehler der AI im Testszenario | auf 90 Klicks korrigiert, Rechnung als Kommentar |
| T-02 | „KI-Generatoren erzeugen mehr Debt **pro TPS** als Menschen“ schlug fehl | AI hat die Anforderung überinterpretiert; gemeint ist „pro Einheit“. Pro Token erzeugt ein Praktikant 10× mehr Debt als ein Copilot | Test auf „pro Einheit“ korrigiert, **Code nicht angepasst**. Balancing-Frage an den PO dokumentiert |
| T-03 | Toleranz `5e-7` bei 180 700 Tokens zu streng | Epoch-ms-Zeitstempel (~1,8e12) haben ~0,24 µs Auflösung, also ~1e-9 relativer Fehler | Toleranz begründet gelockert. Kein Bug, aber Root Cause verstanden |
| T-04 | user-event-Tests mit Fake-Timern hingen (Timeout) | Testing Library erkennt nur Jest-Fake-Timer | dokumentierter `jest`-Shim im Setup |
| T-05 | „keine Timer nach Unmount“ via `vi.getTimerCount() === 0` schlug fehl | Annahme falsch: 2 Timer gehören dem React-Scheduler | stattdessen geprüft: beide eigenen Intervalle werden gelöscht, nach Unmount wird nicht mehr gespeichert |
| T-06 | Test „Partikel verschwindet nach Animation“: die erste Assertion wäre **auch bei falschem Code grün** gewesen | jsdom hat kein `AnimationEvent`, React hängt keinen Listener an | Test entfernt und in E2E (echter Browser) verlegt |

Wichtig: In keinem Fall wurde ein Test so angepasst, dass er einen echten Fehler verdeckt. Wo Tests wegen echter Fehler rot waren (B-01 bis B-06), wurde der Anwendungscode korrigiert (siehe [bug-fixes.md](bug-fixes.md)).

## 7. Bekannte Einschränkungen

- Zwei offene Tabs überschreiben sich gegenseitig (R-03), Speicherplatz voll führt zu „Speichern nicht möglich“ statt zum Laden (R-04). Beide sind dokumentiert und auf nach dem MVP verschoben.
- E2E nur in Chromium; Firefox/WebKit lassen sich über `projects` in `playwright.config.ts` ergänzen.
- Die Dev-Abhängigkeit StrykerJS bringt 5 moderate `npm audit`-Meldungen (ReDoS/DoS in `minimatch`/`qs`) mit. Sie betreffen nur das lokale Werkzeug, nicht das ausgelieferte Spiel.

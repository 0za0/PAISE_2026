# Bug Fixes (Phase 4)

Jeder Fehler wurde zuerst durch einen **fehlschlagenden Test reproduziert**, dann an der Ursache behoben und danach durch den grünen Test bestätigt. Die Tests bleiben als Regressionstests im Repository.

Quelle: E = eigene Durchsicht, R = AI-Code-Review ([code-review.md](code-review.md)), T = Test (Property / Komponententest).

## B-01: Prototyp-Schlüssel als ID verfälschen den Spielstand

- **Quelle:** E + R-02 · **Schwere:** mittel · **Story:** US-01, US-02
- **Symptom:** `buyGenerator(state, 'constructor')` und `buyUpgrade(state, 'toString')` lieferten `ok: true` mit `tokens: NaN`. Ein Spielstand mit `NaN` wird als `null` gespeichert, beim nächsten Start ist er „korrupt“ und der Fortschritt weg.
- **Root Cause:** `GENERATOR_BY_ID`/`UPGRADE_BY_ID` waren normale Objekte (`Object.fromEntries`). `id in table` und `table[id]` finden auch geerbte Mitglieder von `Object.prototype`. Die Prüfung auf unbekannte IDs war dadurch wirkungslos. Der bestehende Test nutzte die ID `'nope'` und reproduzierte damit genau die Annahme des Codes.
- **Fix:** Nachschlagetabellen ohne Prototyp (`Object.create(null)`, eingefroren) in `src/game/config.ts`, zusätzlich `Object.hasOwn` in `buyGenerator`/`buyUpgrade` (`src/game/engine.ts`).
- **Test:** `engine.edge.test.ts`, „rejects prototype key …“ (10 Fälle; vorher 10× rot).
- **Erreichbarkeit:** Über die UI nicht erreichbar (IDs sind typisiert), aber die Engine versprach explizit `UNKNOWN_GENERATOR`/`UNKNOWN_UPGRADE`.

## B-02: Achievements werden nach „Zurücksetzen“ nicht mehr angekündigt

- **Quelle:** E + R-09 · **Schwere:** gering (UX) · **Story:** US-10
- **Symptom:** Nach einem Reset erscheint beim ersten Klick kein Toast „Hello World“.
- **Root Cause:** `AchievementToasts` merkt sich angekündigte IDs in einem `seen`-Set für die gesamte Sitzung. Wird die Liste freigeschalteter Achievements kleiner (Reset), wurde das Set nie bereinigt: ein Cache ohne Invalidierung.
- **Fix:** `src/components/Toasts.tsx` entfernt beim Effekt alle IDs aus `seen`, die nicht mehr freigeschaltet sind.
- **Tests:** `Toasts.test.tsx` „announces achievements again after the game was reset“ (vorher rot), dazu App-Ebene in `mvp-use-case.test.tsx`.

## B-03: Manipulierter oder verschobener Spielstand sperrt den Refactoring Sprint dauerhaft

- **Quelle:** E + R-07 · **Schwere:** mittel · **Story:** US-03, US-10 (Robustheit)
- **Symptom:** `refactor.cooldownEndsAt: 9e15` im Spielstand → „Team erholt sich“ für immer.
- **Root Cause:** `parseSave` prüfte Zeitstempel nur auf „nicht negativ“. Die Begrenzung auf die vorgesehene Dauer gab es nur in `rebaseClock`, und die wird nur aufgerufen, wenn `lastSimulatedAt` in der Zukunft liegt.
- **Fix:** `parseSave` (`src/game/persistence.ts`) führt den geladenen Zustand durch `rebaseClock(state, lastSimulatedAt)`. Die bestehende Invariante „Timer höchstens Dauer bzw. Cooldown ab jetzt“ gilt damit auch beim Laden, ohne neue Logik.
- **Tests:** `persistence.test.ts` „clamps refactor timers …“ (vorher rot). Gegenprobe: Der Property-Test `persistence.property.test.ts` findet den Fehler ohne Fix selbstständig (Gegenbeispiel `endsAt: 1e306`).

## B-04: Unrealistische Generatorzahlen erzeugen NaN-Tokens

- **Quelle:** R-06 (von uns übersehen) · **Schwere:** mittel · **Story:** US-10 (Robustheit)
- **Symptom:** Spielstand mit `agent: 1e306` → Roh-TPS `Infinity` → ein Segment der Länge 0 ergibt `Infinity × 0 = NaN` → Tokens `NaN` → beim nächsten Start „korrupt“.
- **Root Cause:** Die Validierung akzeptierte Werte, die im Spiel unmöglich sind. Ab ~5 070 Einheiten kostet selbst der billigste Generator `Infinity`.
- **Fix:** `MAX_GENERATOR_COUNT = 10_000` in `src/game/persistence.ts`; geladene Anzahlen werden darauf begrenzt (konsistent zur bestehenden Bereinigung: negativ → 0, Kommazahl → abgerundet).
- **Tests:** `persistence.test.ts` „caps generator counts …“ (vorher rot). Der Property-Test findet den Fehler auch isoliert (Gegenbeispiel `junior: 1e306`).

## B-05: NaN wird als „∞“ angezeigt

- **Quelle:** E (R-20 nur teilweise) · **Schwere:** gering
- **Symptom:** `formatNumber(NaN)` → „∞“, `formatNumber(-Infinity)` → „∞“, `formatDuration(NaN)` → „NaN s“, `formatDuration(Infinity)` → „Infinity h“.
- **Root Cause:** `!Number.isFinite(value)` fasste `NaN` und `±Infinity` zusammen. Ein Rechenfehler sah dadurch wie ein plausibler Wert aus und war schwerer zu diagnostizieren.
- **Fix:** `src/game/format.ts`: `NaN` → „–“, `±Infinity` mit Vorzeichen; `formatDuration` gibt für nicht-endliche Werte „–“ aus.
- **Tests:** `format.test.ts` „non-finite …“, „formatDuration · edge cases“ (4 vorher rot).

## B-06: Debt-Meter meldet Screenreadern nie „voll“

- **Quelle:** R-19 · **Schwere:** gering (Barrierefreiheit)
- **Root Cause:** `aria-valuemax={ZONES.length}` = 4, aber die Stufen laufen von 0 bis 3.
- **Fix:** `aria-valuemax={ZONES.length - 1}` in `src/components/DebtPanel.tsx`.
- **Test:** `DebtPanel.test.tsx` „debt … → level …“ (4 vorher rot).

## Wartbarkeits-Korrekturen (kein Fehlverhalten)

| Befund | Änderung |
| --- | --- |
| R-10 | UI-Texte leiten Werte aus `REFACTOR`/`SAVE` ab („−50 % Produktion“, „Autosave alle 10 s“). Ein Balancing-Wert lässt sich jetzt ändern, ohne dass die Texte falsch werden |
| R-14 | `debtLevel()` in `engine.ts`; die dreifach duplizierte Berechnung in `DebtPanel`, `ResourceBar`, `StatusBar` entfernt, magische Zahl `3` ersetzt |

## Kein Bug, aber festgehalten

- **T-02 (Balancing):** Pro erzeugtem Token macht ein Praktikant 0,1 Debt, ein Copilot nur 0,011. Pro Einheit erzeugt die KI mehr Debt (wie gefordert), pro Leistung ist sie aber „sauberer“. Das könnte der Satire-Idee widersprechen. Frage an den PO, Werte unverändert gelassen.
- **T-03 (Gleitkomma):** Zeitstempel in Epoch-Millisekunden haben ~0,24 µs Auflösung; Ergebnisse weichen relativ um ~1e-9 ab. Für ein Idle-Game irrelevant; Testtoleranzen sind entsprechend begründet.

# Systematischer AI-Code-Review (Phase 4)

Stand: 21.12.2026 · Gegenstand: Produktionscode in `src/` (Branch `mvp`, Commit `6a15c07`)

## 1. Vorgehen

1. **Unabhängiger AI-Review:** Ein separater Claude-Code-Subagent (Opus 5.5, read-only) bekam nur den Code, die Anforderungen (`mvp.md`, User Stories) und die ADRs, **nicht** unsere eigenen Vermutungen. So sollte er unabhängig urteilen und nicht unsere Hypothesen bestätigen. Vorgegebene Kategorien:
   1. potenzielle Bugs und Logikfehler (inkl. Abweichungen von `mvp.md`),
   2. Fehlerbehandlung und Eingabevalidierung,
   3. Sicherheit,
   4. Codequalität und Wartbarkeit,
   5. unnötige Komplexität und Duplikation,
   
   dazu eine Liste fehlender Testfälle. Jeder Befund sollte Ort, Schweregrad, ein konkretes Fehlerszenario und eine Konfidenz enthalten.
2. **Parallele eigene Durchsicht** des Codes, bevor das AI-Ergebnis vorlag, damit wir es vergleichen konnten.
3. **Verifikation jedes Befunds:** möglichst über einen automatisierten Test, der den Fehler reproduziert (rot), dann Fix (grün). Sonst über Codeanalyse oder Gegenrechnung.
4. **Bewertung:** bestätigt / teilweise korrekt / falsch; Entscheidung: behoben / dokumentiert / zurückgestellt / abgelehnt.

## 2. Ergebnisse und Bewertung

Kat.: B = Bug, V = Validierung/Fehlerbehandlung, S = Sicherheit, Q = Qualität/Wartbarkeit, K = Komplexität/Duplikation

| ID | Kat. | AI-Schwere | Befund (Kurzfassung) | Verifikation | Bewertung | Entscheidung |
| --- | --- | --- | --- | --- | --- | --- |
| R-01 | B | major | Offener Tab nach 72 h Standby: keine 8-h-Grenze, Debt wächst, kein Offline-Bericht | Zahlen nachgerechnet (141 300 Tokens, 12 960 Debt): **korrekt** | **Teilweise falsch:** `mvp.md` definiert Offline als „Spiel geschlossen“; die Vision sagt ausdrücklich „läuft im Hintergrund weiter“. Ein offener Tab *spielt*, Debt-Wachstum ist gewollt. Kein Anforderungsverstoß, Schweregrad überschätzt | abgelehnt als Bug; als Designfrage notiert (überlappt mit R-08) |
| R-02 | V | minor | `in`/Index-Zugriff auf ID-Tabellen trifft `constructor`, `toString` …, Ergebnis `tokens: NaN` | 10 Tests rot reproduziert | **bestätigt**; deckt sich mit eigener Durchsicht | **behoben (B-01)** |
| R-03 | B | major | Zwei Tabs überschreiben sich gegenseitig beim Autosave | Codeanalyse: korrekt | bestätigt; Einzelspieler-Randfall, Schwere eher minor | zurückgestellt (nach MVP: `storage`-Event / BroadcastChannel) |
| R-04 | V | minor | Schlägt der Schreibtest fehl (Quota voll), wird ein vorhandener Spielstand nicht geladen | Codeanalyse: korrekt | bestätigt, seltener Fall | zurückgestellt |
| R-05 | V | minor | Dialog sagt „Sicherung behalten“, auch wenn das Backup fehlschlug; „Rollback zerstört Spielstand“ | Codeanalyse | **teilweise falsch:** bei neuerer Version wird ebenfalls gesichert, der Spielstand wird also nicht zerstört. Richtig ist nur der ungeprüfte Fehlerfall des Backups | zurückgestellt |
| R-06 | V | minor | Manipulierter Spielstand `agent: 1e306` → TPS `Infinity` → `NaN` → nächster Start „korrupt“ | Test rot, Property-Test fand es ebenfalls | **bestätigt**, von uns übersehen | **behoben (B-04)** |
| R-07 | V | minor | Refactor-Zeitstempel im Spielstand nicht begrenzt → Sprint dauerhaft gesperrt | Test rot | **bestätigt**; deckt sich mit eigener Durchsicht | **behoben (B-03)** |
| R-08 | S | minor | Systemuhr verstellen = Gratis-Fortschritt | Codeanalyse | korrekt, laut ADR 001 akzeptiertes Risiko (lokales Einzelspieler-Spiel) | dokumentiert, kein Fix |
| R-09 | B | minor | Toasts erscheinen nach „Zurücksetzen“ nicht mehr | Komponententest rot | **bestätigt**; deckt sich mit eigener Durchsicht | **behoben (B-02)** |
| R-10 | Q | minor | UI-Texte „halbe Produktion“, „Autosave alle 10 s“ fest im Code statt aus der Konfiguration | Codeanalyse | bestätigt; verletzt das Qualitätsziel „Balancing ohne Codeänderung“ | **behoben** |
| R-11 | Q | minor | Achievement „Spaghetti Code“ = 1. Schwelle, die Schwelle „Spaghetti Code“ ist aber die 2. | bestätigt | Spezifikation verlangt genau so; Namenskonflikt ist PO-Entscheidung | an PO |
| R-12 | B | nit | Cooldown ab Sprint-Start → effektiv 90 s Pause | korrekt | mehrdeutige Anforderung | an PO, Verhalten per Test fixiert |
| R-13 | Q | minor | Speicherfehler auf Mobilgeräten unsichtbar (`sb-hide-mobile`) | CSS geprüft: korrekt | bestätigt | zurückgestellt |
| R-14 | K | minor | Debt-Stufe in 3 Komponenten dupliziert, magische Zahlen 2/3 | korrekt | bestätigt | **behoben** (`debtLevel()` in der Engine) |
| R-15 | Q | nit | `boot()` schreibt beim Rendern, Ref-Zuweisung im Render, StrictMode doppeltes Backup | korrekt (nur Dev-Modus) | bestätigt, geringe Auswirkung | zurückgestellt |
| R-16 | Q | nit | Schleifen-Guard in `advance()` würde Zeit stillschweigend verwerfen | Mutation Testing: Guard-Mutanten sind äquivalent, also nie erreicht | korrekt, aber praktisch irrelevant | dokumentiert |
| R-17 | Q | nit | `buyUpgrade` ruft `unlockAchievements` nicht auf (inkonsistent zu `buyGenerator`) | geprüft | **irrelevant:** Upgrades beeinflussen keine Achievements, `advance()` prüft ohnehin | abgelehnt |
| R-18 | Q | nit | Schema-Version an zwei Stellen definiert | korrekt | bestätigt | zurückgestellt |
| R-19 | B | nit | `aria-valuemax` des Debt-Meters = 4, Maximum ist aber 3 | Komponententest rot | **bestätigt** (Barrierefreiheit) | **behoben (B-06)** |
| R-20 | V | nit | `formatDuration(NaN)` → „NaN s“, `formatPercent` rundet statt abzuschneiden | Tests | Dauer: bestätigt. Prozent: Rundung ist für Prozente angemessen, kein Bug | **teilweise behoben (B-05)** |

### Befunde zu fehlenden Tests (MT-01 … MT-10)

| ID | AI-Aussage | Bewertung |
| --- | --- | --- |
| MT-01, MT-03, MT-04, MT-05, MT-06, MT-08, MT-09, MT-10 | diverse Lücken (Prototyp-IDs, `rebaseClock`-Begrenzung, Offline-Grenzen, `parseSave`-Sonderfälle, `useGame`, Komponenten, Format) | **korrekt**: alle umgesetzt (siehe [testing.md](testing.md)) |
| **MT-02** | „Kein Test für einen `advance()`-Aufruf über mehrere Schwellen“ | **falsch:** Der bestehende Test „is independent of tick granularity“ (50 Juniors + 3 Copilots, 4 Debt/s über 1 h → 14 400 Debt) überschreitet alle drei Schwellen und vergleicht sogar mit 100-ms-Schritten. Ergänzt wurde nur ein Test mit von Hand berechnetem Ergebnis |
| **MT-07** | „`spaghetti-code` und `clean-coder` werden nicht getestet“ | **falsch:** Beide werden in `engine.test.ts` geprüft („applies debt penalties …“ bzw. „halves debt immediately …“) |

## 3. Fehlerhafte und unvollständige AI-Ergebnisse (Analyse)

1. **Falsche Anforderungsinterpretation (R-01).** Die AI hat die Rechnung korrekt reproduziert und daraus einen „major“ Anforderungsverstoß abgeleitet. Die Regel „Offline: max. 8 h, ohne Debt“ gilt aber laut `mvp.md` für ein geschlossenes Spiel. Ein im Hintergrund laufender Tab ist gewollter Idle-Betrieb („läuft im Hintergrund weiter“, Projektvision). Hätten wir den vorgeschlagenen Fix übernommen (Lücken > 60 s im Tick wie Offline behandeln), wäre die Debt-Mechanik für Idle-Spieler ausgehebelt worden. *Lehre:* AI-Reviews prüfen gegen den Text, den sie sehen, und gewichten den Kontext (Vision, Spielgenre) zu wenig.
2. **Sachlich falsche Aussagen über vorhandene Tests (MT-02, MT-07).** Der Review behauptete, es gebe keine Tests, die tatsächlich existieren. Vermutlich hat die AI nach expliziten Assertions gesucht und Tests mit anderem Fokus übersehen. *Lehre:* „Fehlende Tests“-Listen einer AI sind Hinweise, keine Fakten; jede Aussage muss gegen den Code geprüft werden.
3. **Übertreibung (R-05).** „Rollback zerstört den Spielstand“ stimmt nicht, weil auch neuere Versionen gesichert werden. Der eigentliche (kleinere) Fehler ist das unbestätigte Backup.
4. **Unvollständigkeit.** Der Review fand `formatDuration(NaN)`, übersah aber, dass `formatNumber(NaN)` „∞“ und `formatNumber(-Infinity)` „∞“ ohne Vorzeichen anzeigt. Das haben wir selbst gefunden (B-05). Auch die Balancing-Auffälligkeit „Praktikant erzeugt pro Token 10× mehr Debt als Copilot“ (T-02) kam erst durch einen Test ans Licht, nicht durch den Review.
5. **Irrelevante Befunde (R-17).** Formale Inkonsistenz ohne Auswirkung; abgelehnt.

Positiv: Der Review fand R-06 (NaN durch extreme Generatorzahlen), den wir selbst übersehen hatten, und bestätigte unabhängig drei unserer eigenen Funde (R-02, R-07, R-09). Die Sicherheitsbewertung (keine Injection: React escaped, kein `eval`/`dangerouslySetInnerHTML`, JSON wird gegen eine Allowlist validiert, strikte CSP in `public/_headers`) haben wir nachgeprüft und teilen sie.

## 4. Zusammenfassung

| | Anzahl |
| --- | --- |
| Befunde gesamt (R-01 … R-20) | 20 |
| bestätigt | 14 |
| teilweise korrekt / Schweregrad falsch | 3 (R-01, R-05, R-20) |
| irrelevant / abgelehnt | 1 (R-17) |
| PO-Entscheidung (Spezifikation mehrdeutig) | 2 (R-11, R-12) |
| behoben | 8 (R-02, R-06, R-07, R-09, R-10, R-14, R-19, R-20 teilweise) |
| falsche „fehlender Test“-Aussagen | 2 (MT-02, MT-07) |

Ein AI-Review ist ein guter Startpunkt mit hoher Trefferquote, aber kein objektiver Qualitätsnachweis. Ohne die Verifikation per Test wären ein unnötiger und schädlicher Fix (R-01) und zwei falsche Testlücken übernommen worden.

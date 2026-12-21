# KI Verwendung


- Requirements besser formulieren
	- z.B "Bitte verbessere die Formulierung dieser Requirements, bringe sie in den Standard UC-XX und verbessere die beschreibungen."
- Namensfindung	
	- "Schlage ein paar lustige Namen für unser Projekt vor"

- Verbesserung der finalen Requirements
    - Bitte verbessere dieses Requirements doc ohne die requirements an sich zu verändern, kläre unklarheiten und mach es zu einem Legitemen Requirements Dokument, welches in einem Enterprise Unternehmen vorkommen würden.

- MVP ableiten
    - Aus dem finalen Requirements Dokument wurde ein MVP Dokument (`docs/mvp.md`) erstellt, das sich auf die MUST-Stories beschränkt.

- Architekturentscheidungen
    - Unterstützung beim Abwägen von Architekturoptionen und beim Formulieren der ADRs (`docs/adr/`, z.B. Client-seitige Architektur und lokale Persistenz).

- Dokumentation pflegen


Prompts:

Bitte baue aus folgendem requirements Dokument ein MVP Dokument

# Model
Opus 5.5 (High)

# Reflektion
- Erstaunlich Gut
- Besonders hilfreich beim Umformulieren und Strukturieren von bestehendem Text
- Die Ergebnisse müssen trotzdem gegengelesen werden, da die KI Annahmen treffen kann, die nicht im Original stehen


## Implementation
Kleine Funktionen selber geschrieben mainly game loop etc.
Da viel context gegeben war, konnte claude
Stack war schon vorgegeben
Setup docs wurden von KI auch raffiniert (ist eigentlich nur npm run dev, gibt hier nicht viel zu sagen aber wir wollten auch auf cloudflare deployen in der zukunft)
UI war in V1 sehr miserabel, wurde durch KI raffiniert.
# Architektur von CDESIGN

## Auslieferung

Die Datei [index.html](index.html) enthält die Oberfläche, den Editor, die 3D-Darstellung, die Vorlagendefinitionen, alle benötigten Schriftdateien und die Lizenztexte. Nach dem Build kann man sie allein in einen beliebigen Ordner kopieren. Der Browser braucht für den Betrieb keinen Server.

```mermaid
flowchart LR
  subgraph Build
    A[Quellcode und Canvix-Module] --> B[Node.js und esbuild]
    C[Schriften und Lizenzen] --> B
    B --> D[index.html]
  end
  D -->|Doppelklick| E[Browser]
  D -->|optional| F[Lokaler HTTP-Server]
  F --> E
  G[Bilder und Projektdatei] -->|Dateiauswahl| E
  E --> H[Projekt im Arbeitsspeicher]
  E -->|optional| W[Lokaler Web Worker]
  M[Ausgewählte Modelldatei] --> W
  W -->|Vorschau und Bestätigung| H
  H --> I[Konva und Three.js]
  I --> J[Zeichenfläche und Vorschau]
  I --> K[PNG, JPG, WebP, SVG, PDF, PPTX, Film]
  H --> L[Projekt als JSON]
  H -->|Autosicherung und Bibliotheken| M[(IndexedDB)]
  H <-->|Opt-in| O[WebRTC oder BroadcastChannel]
  H <-->|Opt-in| P[Lokaler Begleitdienst]
  P --> Q[Apple Vision]
  P -->|Bestätigter Auftrag| R[Gemini]
  H -->|Bestätigter Auftrag mit eigenem Schlüssel| R
  N[MCP über stdio] -->|Entwurf oder Projektdatei| E
```

## Sprachen und rechtliche Angaben

[src/start.js](src/start.js) öffnet bei einem direkten Link auf `#impressum`, `#datenschutz`, `#ki-hinweise` oder `#lizenzen` zuerst den passenden Artikel. Erst beim Wechsel in den Editor startet [src/app.js](src/app.js). Dadurch benötigt der Aufruf eines Rechtstextes keinen Zugriff auf die Projektdatenbank. Die Artikel in [Deutsch](src/legal.html) und [Englisch](src/legal-en.html) und die [Quellenliste](scripts/credits.mjs) sind in der HTML-Datei enthalten.

[src/i18n.js](src/i18n.js) verknüpft die deutschen Oberflächentexte mit den lokalen Wörterbüchern für [Editor](src/en-edit.js), [Studio](src/en-studio.js) und [Dienste](src/en-services.js). Ein MutationObserver berücksichtigt auf Englisch auch später eingefügte Bedienelemente. Die Originalbezeichnungen bleiben für die Rückkehr zur deutschen Anzeige verfügbar. Formularwerte, Inhalte der Zeichenfläche und mit `translate="no"` markierte Benutzereingaben bleiben unberührt. Für neue Beschriftungen sind die Wörterbücher und bei Bedarf die Muster für dynamische Texte zu ergänzen.

Die Sprache gilt für den Tab. Beim Online-Aufruf trägt der Schalter die englische Einstellung als `lang=en` in die Adresse ein. Eine Sprachwahl schreibt keine Cookies oder Webspeichereinträge. Die Übersetzung der Benutzeroberfläche verwendet keine KI und keine Netzwerkanfragen.

## Build und lokaler Server

Der [Build](scripts/build.mjs) bündelt JavaScript, TypeScript und CSS mit esbuild, bettet lateinische WOFF2-Schriften ein und nimmt die Lizenztexte der Laufzeitpakete auf. Die Schriftfamilien decken die Originale und ihre Varianten ab. Für weitere Schriftzeichen und Emojis greift der Browser auf Systemschriften zurück. Das Erscheinungsbild kann dadurch zwischen Geräten variieren.

Der optionale [Server](scripts/server.mjs) verwendet nur Node.js-Standardmodule. Er akzeptiert GET und HEAD für `/` und `/index.html`. Abweichende Pfade ergeben 404, andere Methoden 405. Er lauscht auf `127.0.0.1` und stellt keine Schnittstelle zum Speichern oder Hochladen von Designs bereit.

## Editor

| Modul | Aufgabe |
| --- | --- |
| [app.js](src/app.js) | Befehle, Tastatur, Zwischenablage, Dateioperationen und Auswahl |
| [model.js](src/model.js) | Projektformat, Eingabeprüfung, Größenänderung und 60 Schritte Bearbeitungsverlauf |
| [designs.js](src/designs.js) | Acht neue Entwürfe und Anbindung der Canvix-Sammlungen |
| [library.js](src/library.js) | Vorlagensuche, Kategorien, Zeichenwerkzeuge und Vorschauen |
| [board.js](src/board.js) | Zeigerinteraktion, Transformationen, Hilfslinien und Zoom |
| [render.js](src/render.js) | Gemeinsame Szenenerzeugung für Zeichenfläche, Vorschau und Export |
| [sculpture.js](src/sculpture.js) | Three.js-Geometrie, Farbverläufe, Beleuchtung und CPU-Darstellung |
| [inspector.js](src/inspector.js), [ui.js](src/ui.js), [dialogs.js](src/dialogs.js) | Eigenschaften, Ebenen, Bedienelemente und Dialoge |

### Ergänzungen in Version 2

- [studio.js](src/studio.js) verbindet die Dialoge mit dem Verlauf und den gemeinsamen Werkzeugen. [business.js](src/business.js) enthält die CSV-Verarbeitung, die lokale Bibliothek, die Helligkeitszuordnung und den Designcheck. Ein benanntes Bildfeld erwartet einen lokalen Dateinamen.
- [graphics.js](src/graphics.js) zeichnet Tabellen und Diagramme aus gemeinsamen Geometriedaten. Zuschnitt, Formmasken und Freistellung ändern die Quelldatei nicht. Die Freistellung vergleicht zusammenhängende Pixel vom Rand aus mit der geschätzten Hintergrundfarbe.
- [movie.js](src/movie.js) arbeitet mit der Animationslogik von Canvix. Eine gemeinsame Zeitleiste steuert Konva, die Videoelemente und den Web-Audio-Mix. MediaRecorder nimmt das Canvas und den Mix in Echtzeit auf. Browser und Codecs bestimmen das Ausgabeformat.
- [drafts.js](src/drafts.js) und [MCP](MCP.md) verwenden denselben OpenTempl-Interpreter. Die lokale Vorlagensuche gewichtet die Begriffe mit TF-IDF. Der optionale Sprachmodellaufruf erfolgt über die Browser-API. Ein Modelldownload kann auf Wunsch vom Browser durchgeführt werden. Im HTML liegen keine API-Schlüssel.
- Der Vektor-PDF- und PPTX-Export übernimmt geeignete Elemente als Text und Formen. Für Spezialeffekte erzeugt der Renderer einzelne PNG-Ebenen. Der Build übernimmt [119 komprimierte Schriftdateien](src/print-fonts.json) zur Offline-Einbettung. Nach einer Änderung der Fontsource-Pakete erzeugt [prepare-fonts.py](scripts/prepare-fonts.py) das Archiv mit Python, FontTools und Brotli neu. Für den normalen Build genügen Node.js und die festgeschriebenen npm-Abhängigkeiten.

### Ergänzungen in Version 3

- [workspace.js](src/workspace.js) verwaltet die Arbeitskopien, Ordner, Medien, Schriftdateien und Markenpakete. Lokale Kennungen werden beim Export weggelassen. [fonts.js](src/fonts.js) registriert die mit dem Projekt geöffneten Schriften im Browser.
- [imports.js](src/imports.js) bündelt PDF.js einschließlich Worker-Code, liest PPTX-Teile mit fflate und verarbeitet SVG als isoliertes Bild. [outputs.js](src/outputs.js) übernimmt die Seitenauswahl, GIF mit gifenc, ZIP und Druck-PDF.
- [drawing.js](src/drawing.js) verbindet Paper.js mit den Pfad- und Formwerkzeugen sowie qrcode-generator mit dem QR-Dialog. [media3.js](src/media3.js) ergänzt Zeitleiste, Wellenformen, Sprachaufnahme und Präsentation.
- [sharing.js](src/sharing.js) tauscht Projektstände über BroadcastChannel oder einen direkten WebRTC-Datenkanal aus. Der Abgleich wurde in Version 4 ersetzt.
- [ops.js](src/ops.js) prüft Änderungsbefehle für KI, MCP und lokale JSON-Plugins. [intelligence.js](src/intelligence.js) bindet Browsermodelle und den [optionalen Begleitdienst](scripts/companion.mjs) auf Port 4174 an. Die HTML-Datei enthält keine Zugangsdaten. Für Datenanfragen erlaubt die Sicherheitsrichtlinie neben dem lokalen Dienst die konkrete Gemini-Adresse `https://generativelanguage.googleapis.com/v1beta/interactions`. Der eigentliche Node-Webserver auf Port 4173 bleibt unverändert.
- [ai-settings.js](src/ai-settings.js) hält den persönlichen Schlüssel und die Modellnamen im laufenden Tab. Optional wird eine mit AES-GCM verschlüsselte Kopie unter `cdesign.gemini.v1` in localStorage abgelegt. Das Passwort wird per PBKDF2 mit SHA-256, 600.000 Durchläufen und zufälligem Salt verarbeitet. Das Passwort bleibt außerhalb des App-Speichers. [gemini.js](src/gemini.js) verwendet den Schlüssel als HTTP-Header. Der Browser sendet keine Cookies und folgt keinen Weiterleitungen.
- Das App-Symbol [cdesign.svg](icons/cdesign.svg), die PNG-Variante und das Touch-Symbol werden beim Build in die HTML-Datei eingebettet.
- [VERSION-3.md](VERSION-3.md) beschreibt Aktivierung, Datenübertragung und technische Grenzen.

### Ergänzungen in Version 4

- [sharing.js](src/sharing.js) ordnet jeder vom Gastgeber gesendeten Fassung eine Revision zu. Der Gast sendet seine Änderungen mit der Ausgangsrevision und wartet die Bestätigung ab. [merge.js](src/merge.js) vergleicht Ausgangsversion und beide neuen Fassungen nach Kennung von Seite, Ebene oder Kommentar. Unabhängige Eigenschaften lassen sich zusammenführen. Text und Zeichenstile sowie Medien und ihre Quellen bleiben jeweils zusammen. Widersprüche werden zur Auswahl angezeigt. Bei fehlender Ausgangsversion bricht der Abgleich ab. Die letzten 40 gesendeten Fassungen bis zusammen 48 Millionen Zeichen liegen dafür im Arbeitsspeicher.
- [workspace.js](src/workspace.js) legt bei aktiver Autosicherung höchstens zwölf automatische Stände je Projekt in IndexedDB ab. Das Zeitintervall beträgt mindestens zehn Minuten. [business.js](src/business.js) schreibt den Versionsindex und die Projektdaten in einer gemeinsamen Transaktion. [text-edit.js](src/text-edit.js) berechnet die Position markierter Zeichen nach Ersetzungen anhand der UTF-16-Positionen des ursprünglichen Textes.
- [layout.js](src/layout.js) skaliert alle Seiten einer unabhängigen Kopie. Die adaptive Anordnung berücksichtigt Gruppen, flächige Hintergründe und bei passenden Hochformatmotiven die Aufteilung in Text und Bild. [reuse.js](src/reuse.js) zeigt die Vorschau, speichert Projektkopien, erstellt ZIP-Dateien und bedient Rahmen und Formatübertragung.
- Das bestehende Projektformat erhält optionale Felder für QR-Daten, bereinigte SVG-Quellen, Rahmen, Textstile und Weblinks. Die Pixelvorschau bleibt in den Bilddaten. Eine erneut bearbeitete SVG wird vor der Rasterung nochmals geprüft. Der Editor fügt die SVG-Knoten nicht in seine Oberfläche ein.
- [import-styles.js](src/import-styles.js) verfolgt PDF-Schrift- und Farbwechsel und wertet PowerPoint-Zeichenstile und Platzhalter aus. [pdf-links.js](src/pdf-links.js) erzeugt Link-Annotationen für HTTP- und HTTPS-Adressen. Die Koordinaten berücksichtigen Drehung, Seitenrand und den Versatz des Druckbereichs.

### Werkzeuge in Version 5.0

- [commands.js](src/commands.js) verbindet die Befehlssuche und das Kontextmenü mit den Aktionen des Editors. Verfügbarkeiten hängen von der Auswahl, den aktiven Eigenschaften und dem Dokument ab. Dialogwechsel berücksichtigen das asynchrone Schließereignis, damit laufende Medien und neue Fenster geöffnet bleiben.
- [gestures.js](src/gestures.js) führt die Rahmenauswahl im Koordinatensystem der Zeichenfläche aus. Zwei Berührungspunkte steuern den Zoom. [arrange.js](src/arrange.js) berechnet die Anordnung anhand der sichtbaren Objektgrenzen. Vor dem Kopieren auf mehrere Seiten wird die gesamte Änderung gegen die Projektgrenzen geprüft. Jede Kopie erhält neue Ebenen- und Gruppenkennungen.
- [text-layout.js](src/text-layout.js) leitet Zeilen, Einzüge und tatsächliche Schriftgrößen aus dem aktuellen Feld ab. Gespeichert werden die Ausgangsgrößen, `autoFit`, `maxLines` und `listStyle`. [render.js](src/render.js) nutzt diese Angaben für Arbeitsfläche, Vorschau und Export. Die Ausgabe dieser Felder wurde in Version 6 erweitert.
- [crop.js](src/crop.js) verwendet eine Vorschau im bestehenden Bildknoten. Erst die Bestätigung übernimmt Zoom und Position in das Projekt. [ui.js](src/ui.js) bezieht Markenfarben aus der aktuellen Projektmarke.
- [comments.js](src/comments.js) verwaltet Gesprächsverläufe mit Status und optionaler Verankerung. [team-overlay.js](src/team-overlay.js) zeichnet Markierungen, Zeiger und Auswahlrahmen außerhalb der Exportfläche. Die Sitzungen übertragen Zeiger und Auswahl über separate Nachrichten. Sie landen weder in `History` noch in Projektdateien.
- [workspace.js](src/workspace.js) serialisiert den Ausgangsstand vor der Änderung. Die Warteschlange für IndexedDB hält die Reihenfolge der benannten und zeitgesteuerten Sicherungen ein. Beide folgen der Einstellung für automatische Speicherung.

### Werkzeuge in Version 6.0

- [text-layout.js](src/text-layout.js) ermittelt die Zeilen und die sichtbaren Stile je Textbereich. [render.js](src/render.js) und [dialogs.js](src/dialogs.js) verwenden die Regeln für native Textausgabe und Bildersatz. Der Vektor-PDF-Export bettet passende Schriftteile ein. PowerPoint erhält Absatz- und Zeichenformatierungen. SVG trennt unterschiedlich formatierte Abschnitte mit `tspan`.
- [creative6.js](src/creative6.js) analysiert lokale Bildfarben im Browser, erzeugt bearbeitbare Muster und Geräterahmen und bindet die Symbolbibliothek ein. [arrange.js](src/arrange.js) verschiebt Ebenen und ihre Kommentarverläufe in einem gemeinsamen Verlaufsschritt. Bei Kollisionen trennt die Funktion Gruppen auf der Zielseite.
- [retouch6.js](src/retouch6.js) und [retouch-pixels6.js](src/retouch-pixels6.js) berechnen das Ergebnis der Pinsel lokal. Das Projekt behält die ursprüngliche Bildquelle, Zweitonfarben und Pinselpfade sowie das Ergebnis für schnelle Vorschau und Export. [retouch-data6.js](src/retouch-data6.js) begrenzt die Daten pro Bild auf 150 Striche und 60.000 Punkte.
- [build.mjs](scripts/build.mjs) komprimiert WebAssembly und Laufzeitcode von Tesseract und ONNX Runtime für die HTML-Datei. [local-models.js](src/local-models.js) prüft den SHA-256-Wert der vom Nutzer ausgewählten Datei und entpackt die benötigte Laufzeit bei Bedarf. Die Analyse läuft in einem kurzlebigen Web Worker. Weder der Build noch der Editor laden automatisch Modelle herunter. Modellinhalte landen weder in der Projektdatei noch im Teamspeicher. Bestätigte Ergebnisse und Originalfotos sind Teil des Projekts.
- Die Sitzungskanäle für Version 6 sind von älteren Versionen getrennt. Die Direktverbindung verwendet weiterhin die WebRTC-API des Browsers mit `iceServers: []`. Es gibt keinen voreingestellten PeerJS-, STUN- oder TURN-Dienst. In getrennten Netzen kann die direkte Verbindung scheitern.

### Menüprüfung seit Version 4.0.1

[app.js](src/app.js) aktualisiert die verfügbaren Befehle bei Werkzeug-, Auswahl- und Projektwechseln. Die einzelnen Dialoge steuern ihre lokalen Aktionen anhand der ausgewählten Dateien, Verbindungszustände und Eingabewerte. Ein lokal behandelter Klick wird nicht zusätzlich als globaler Befehl ausgeführt. Die [Menütests](TESTS.md) prüfen die Zuordnung und ausgewählte Ergebnisse einschließlich der Bildwirkung.

### Daten und Verarbeitung

Ein Projekt hat eine gemeinsame Seitengröße. Jede Seite enthält einen Hintergrund und eine geordnete Liste von Elementen. Positionsangaben beziehen sich auf die Pixelkoordinaten der Seite. Der Zoom verändert nur die Ansicht. Auswahlgriffe und Hilfslinien liegen auf einer eigenen Konva-Ebene und erscheinen in keinem Export.

Die Version 1 des Projektformats verwendet `format`, `version`, `design` und `images`. In `images` steht jede eingebettete Bild-, Video- oder Tonquelle nur einmal. Die Bildelemente verweisen über ihren Index darauf. Der Import akzeptiert auch direkt eingebettete Bilddaten. Vor dem Austausch des Projekts prüft der Editor Typen, Größen, Farben, Geometrien und Bildquellen und dekodiert die Bilder. Entfernte URLs werden für Bildelemente abgelehnt.

Das laufende Projekt liegt im Arbeitsspeicher. Für die standardmäßig aktive Autosicherung, die Medienbibliothek, Marken, Versionen und Vorlagen verwendet CDESIGN IndexedDB im aktuellen Browserprofil. Das Löschen von Websitedaten kann diese Kopien entfernen. Die Einzeldatei und die gehostete Seite haben getrennte Speicherbereiche. Es gibt keinen automatischen Upload und keine Telemetrie. Wer die Projektdatei erhält, kann auch eingebettete Bilder und ausgeblendete Elemente lesen. Für die Weitergabe einer fertigen Ansicht eignet sich der Bildexport.

### 3D und Rechenaufwand

Three.js erzeugt aus parametrischen Kurven, einem Torus oder einer Kugel ein Dreiecksnetz. Eine Drehmatrix, Normalen, Tiefenwerte und eine gewählte Palette bestimmen die Farben. Ein orthografischer WebGL2-Renderer berechnet die transparente Ansicht. Ohne WebGL2 verarbeitet ein CPU-Rasterizer dasselbe Netz mit Tiefenpuffer. Die Kantenglättung und feine Rillen können je nach Renderer abweichen.

Die Ausgabe wird als Bildebene in Konva eingefügt. Die Parameter bleiben im Projekt erhalten. Das Ändern der Farbe, der Form oder einer 3D-Achse berechnet das Objekt neu. Beim Verschieben kann der Editor die vorhandene Darstellung wiederverwenden.

- Ein IntersectionObserver lädt Vorschaubilder im Sichtbereich und seinem direkten Umfeld. Bis zu 50 Miniaturen bleiben im Zwischenspeicher.
- Für 3D-Ansichten ist der Zwischenspeicher auf 24 Einträge und rund zwölf Millionen Pixel begrenzt. Es gibt keine dauerhaft laufende Animationsschleife.
- Der Bearbeitungsverlauf teilt unveränderliche Bildzeichenketten zwischen den Zuständen. Zusammenhängende Regler- und Texteingaben belegen jeweils einen Schritt.
- Rasterexporte sind auf 32 Millionen Pixel und 10.000 Pixel Kantenlänge begrenzt. Die Oberfläche bietet entsprechend passende Skalierungen an. Der PDF-Export verarbeitet die Seiten nacheinander.

### Grenzen

Die Oberfläche erlaubt 32 bis 8.000 Pixel pro Seitenkante, maximal 100 Seiten und bis zu 1.000 Ebenen pro Seite. Das Dateilimit beträgt 100 MB für Projekte, 20 MB und 25 Megapixel je eingefügtem Bild. Große Dokumente können den verfügbaren Gerätespeicher schon vorher ausschöpfen. 3D-Bilder werden bis 3.072 Pixel Kantenlänge berechnet, bearbeitete Fotos bis 3.072 Pixel. Ein hochskalierter Export erzeugt in diesen Ebenen keine zusätzlichen Details.

## Übernommene Komponenten

Aus [Canvix 0.36.2](https://github.com/mir-ashiq/canvix/tree/f9ea9caf96d91226b4049f6e168d8aaa1ef2d0fa/src/lib) stammen Modellfabriken, Vorlagen und Varianten, Platzhalter, Grafikpfade, Einrasten, Formgeometrie, Bildfilter, SVG-Serialisierung samt Hilfsmodulen, die Animationsberechnung, die Vektor-PDF- und PowerPoint-Module und der PDF-Writer. Der Quellstand liegt unter [src/canvix](src/canvix) mit [MIT-Lizenz](src/canvix/LICENSE). Die PDF-Writer-Datei liegt direkt im Modulordner. Der Verweis auf den nachladenden Schriftkatalog wurde entfernt. Der SVG-Export übernimmt Zeilen und Grundlinien aus Konva und berücksichtigt die Drehpunkte des lokalen Editors.

Der [OpenTempl-Interpreter](src/opentempl/recipe.ts) liegt mit der [MIT-Lizenz](src/opentempl/LICENSE) im Repository. CDESIGN liest eine begrenzte Menge seiner Operationen und validiert die übersetzten Ebenen vor der Vorschau. Die Gestaltung des Designchecks folgt dem [CheckPanel](https://github.com/noah-thing/opentempl/blob/015064f1005e63563f73ebe0dfbeb84d90439bcc/apps/editor/src/panels/CheckPanel.tsx). Die Ideen für wiederholbare Felder, Textanpassung und das Sortieren von Markenfarben nach Helligkeit stammen aus [OpenDesign](https://github.com/clawnify/OpenDesign/tree/827839e2a977bcd783c42c2b0f770b5c95bab6b9/src). Die Umsetzung ist eigenständig.

Die [Echo-Referenz](https://github.com/GodModeAI2025/Echo/tree/32fe15268be52aaa821bb3483c2ca942536b23c1) dient als Vorbild für die Verteilung als Einzeldatei, die deutsche Oberfläche mit Manrope und die Trennung von Bedienungsanleitung, Architektur und Prüfbericht. CDESIGN enthält keine Live-Sitzungslogik von Echo.

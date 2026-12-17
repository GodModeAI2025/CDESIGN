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
  H --> I[Konva und Three.js]
  I --> J[Zeichenfläche und Vorschau]
  I --> K[PNG, JPG, WebP, SVG, PDF]
  H --> L[Projekt als JSON]
```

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

### Daten und Verarbeitung

Ein Projekt hat eine gemeinsame Seitengröße. Jede Seite enthält einen Hintergrund und eine geordnete Liste von Elementen. Positionsangaben beziehen sich auf die Pixelkoordinaten der Seite. Der Zoom verändert nur die Ansicht. Auswahlgriffe und Hilfslinien liegen auf einer eigenen Konva-Ebene und erscheinen in keinem Export.

Die Version 1 des Projektformats verwendet `format`, `version`, `design` und `images`. In `images` steht jede eingebettete Bildquelle nur einmal. Die Bildelemente verweisen über ihren Index darauf. Der Import akzeptiert auch direkt eingebettete Bilddaten. Vor dem Austausch des Projekts prüft der Editor Typen, Größen, Farben, Geometrien und Bildquellen und dekodiert die Bilder. Entfernte URLs werden für Bildelemente abgelehnt.

Das Projekt bleibt im Arbeitsspeicher. Es gibt keinen automatischen Upload, keine Telemetrie, keine Browserdatenbank und keine lokale Entwurfsablage. Wer die Projektdatei erhält, kann auch eingebettete Bilder und ausgeblendete Elemente lesen. Für die Weitergabe einer fertigen Ansicht eignet sich der Bildexport.

### 3D und Rechenaufwand

Three.js erzeugt aus parametrischen Kurven, einem Torus oder einer Kugel ein Dreiecksnetz. Eine Drehmatrix, Normalen, Tiefenwerte und eine gewählte Palette bestimmen die Farben. Ein orthografischer WebGL2-Renderer berechnet die transparente Ansicht. Ohne WebGL2 verarbeitet ein CPU-Rasterizer dasselbe Netz mit Tiefenpuffer. Die Kantenglättung und feine Rillen können je nach Renderer abweichen.

Die Ausgabe wird als Bildebene in Konva eingefügt. Die Parameter bleiben im Projekt erhalten. Das Ändern der Farbe, der Form oder einer 3D-Achse berechnet das Objekt neu. Beim Verschieben kann der Editor die vorhandene Darstellung wiederverwenden.

- Ein IntersectionObserver lädt Vorschaubilder im Sichtbereich und seinem direkten Umfeld. Bis zu 50 Miniaturen bleiben im Zwischenspeicher.
- Für 3D-Ansichten ist der Zwischenspeicher auf 24 Einträge und rund zwölf Millionen Pixel begrenzt. Es gibt keine dauerhaft laufende Animationsschleife.
- Der Bearbeitungsverlauf teilt unveränderliche Bildzeichenketten zwischen den Zuständen. Zusammenhängende Regler- und Texteingaben belegen jeweils einen Schritt.
- Rasterexporte sind auf 32 Millionen Pixel und 10.000 Pixel Kantenlänge begrenzt. Die Oberfläche bietet entsprechend passende Skalierungen an. Der PDF-Export verarbeitet die Seiten nacheinander.

### Grenzen

Die Oberfläche erlaubt 32 bis 8.000 Pixel pro Seitenkante, maximal 100 Seiten und bis zu 1.000 Ebenen pro Seite. Das Dateilimit beträgt 100 MB für Projekte, 20 MB und 25 Megapixel je eingefügtem Bild. Große Dokumente können den verfügbaren Gerätespeicher schon vorher ausschöpfen. 3D-Bilder werden bis 3.072 Pixel Kantenlänge berechnet, gefilterte Fotos bis 2.048 Pixel. Ein hochskalierter Export erzeugt in diesen Ebenen keine zusätzlichen Details.

## Übernommene Komponenten

Aus [Canvix 0.36.2](https://github.com/mir-ashiq/canvix/tree/f9ea9caf96d91226b4049f6e168d8aaa1ef2d0fa/src/lib) stammen Modellfabriken, Vorlagen und Varianten, Platzhalter, Grafikpfade, Einrasten, Formgeometrie, Bildfilter, SVG-Serialisierung samt Hilfsmodulen und der PDF-Writer. Der Quellstand liegt unter [src/canvix](src/canvix) mit [MIT-Lizenz](src/canvix/LICENSE). Die PDF-Writer-Datei liegt direkt im Modulordner. Der Verweis auf den nachladenden Schriftkatalog wurde entfernt. Der SVG-Export übernimmt Zeilen und Grundlinien aus Konva und berücksichtigt die Drehpunkte des lokalen Editors.

Die [Echo-Referenz](https://github.com/GodModeAI2025/Echo/tree/32fe15268be52aaa821bb3483c2ca942536b23c1) dient als Vorbild für die Verteilung als Einzeldatei, die deutsche Oberfläche mit Manrope und die Trennung von Bedienungsanleitung, Architektur und Prüfbericht. CDESIGN enthält keine Live-Sitzungslogik von Echo.

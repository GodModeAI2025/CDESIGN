# CDESIGN 6.0

[Editor öffnen](https://godmodeai2025.github.io/CDESIGN/) · [English editor](https://godmodeai2025.github.io/CDESIGN/?lang=en) · [Prüfbericht](TESTS.md)

Die Anwendung bleibt eine einzelne HTML-Datei. Öffne sie im Browser und speichere deine Arbeit über **Datei → Projekt speichern**. Bearbeite ältere Projekte in einer Kopie, damit der bisherige Stand erhalten bleibt. Für gemeinsame Sitzungen sollten beide Personen Version 6.0 öffnen.

## 1. Texte weiterbearbeiten und Marken gezielt teilen

- **Textfeld auswählen.** In den Eigenschaften findest du Schriftstärke, Blocksatz und Schreibrichtung. Die verfügbaren Stärken hängen von der Schrift ab. Listen und automatisches Einpassen lassen sich mit einzelnen Hervorhebungen kombinieren.
- **Exportieren.** Wähle **PowerPoint**, **SVG** oder **Vektor-PDF**. Der Hinweis **Ausgabe als Bild** listet betroffene Ebenen auf. Wenn du Text nach dem Export ändern willst, prüfe die Liste und entferne bei Bedarf Effekte wie gebogene Schrift.
- **Weiterarbeiten.** PowerPoint erhält unterstützte Textfelder und Listen. SVG schreibt Text mit formatierten Abschnitten. Das Vektor-PDF erhält durchsuchbare Texte. Bei eigenen Schriften, Spezialeffekten oder bei Rechts-nach-links-Text im PDF kann die Ebene als Bild erscheinen. Schriftstärken, Umbrüche und Zeilenabstände können im Zielprogramm abweichen. Bewahre die Projektdatei auf.
- **Business → Marken verwalten.** Speichere bis zu 24 Farben und wähle das aktive Logo. Für die automatische Anwendung müssen mindestens zwei unterschiedliche Farben und die benötigten Schriftarten verfügbar sein.
- **Business → Markenpakete.** Prüfe vor dem Download die Logos und wähle selbst, welche eigenen Markenschriften ins Paket kommen. Ungenutzte Schriftdateien bleiben draußen. Wenn beim Import eine Schrift fehlt, kannst du sie unter **Text → Eigene Schriften** ergänzen oder einen Ersatz wählen.

## 2. Vorlagen gestalten und Ebenen zwischen Seiten verschieben

1. Wähle unter **Vorlagen** einen Stil und ein Seitenformat. Kombiniere diese Filter mit der Suche und der Kategorie.
2. Öffne **Elemente → Kreativwerkzeuge → Stile**. Lade ein Foto oder verwende ein ausgewähltes Bild als Farbquelle. Wähle eines von sechs Schriftpaaren. Prüfe die Vorschau und wende Farben, Schriften oder beides auf die aktuelle Seite oder alle Seiten an.
3. Unter **Symbole** findest du 562 Grafiken über deutsche und englische Suchwörter. **Muster** bietet sechs bearbeitbare Varianten. Unter **Geräterahmen** kannst du ein Smartphone, Tablet, Notebook oder Browserfenster einsetzen und den Bildschirm mit einem eigenen Bild füllen.
4. Zum Verschieben brauchst du mindestens zwei Seiten. Wähle die Ebenen aus und öffne **Eigenschaften → Auf andere Seiten übertragen → Auf eine andere Seite verschieben**. Ziehe die Auswahl aus der Vorschau auf eine Zielseite. Ein Klick auf das Ziel behält die Position bei. Bestätige mit **Verschieben**. Verankerte Kommentare ziehen mit um. Einmal **Rückgängig** stellt beide Seiten wieder her.
5. Öffne **Business → Designcheck**. Du kannst vorgeschlagene Korrekturen für Schriftgröße und Kontrast zusammen übernehmen. Gesperrte Ebenen bleiben erhalten. Prüfe danach Umbrüche und Lesbarkeit, insbesondere vor Fotos und Verläufen.

## 3. Fotos retuschieren und lokal analysieren

**Ohne Modell.** Füge unter **Bilder** ein Foto ein und wähle es aus. Öffne **Retusche & Zweiton**. Mit **Entfernen** übermalst du eine Störung samt Rand. Das Werkzeug füllt die Stelle aus der Umgebung. Mit **Wiederherstellen** holst du Originalpixel zurück. Striche lassen sich einzeln zurücknehmen. Du kannst die beiden Farben des Zweitonbilds später ändern. Das Werkzeug bearbeitet maximal vier Megapixel und 150 Striche pro Foto.

**Wichtig beim Teilen.** Das Original bleibt in der Projektdatei und wird in einer Teamsitzung geteilt. Verpixelungen lassen sich im Projekt zurücknehmen. Für vertrauliche Inhalte decke die Stelle vollständig ab und prüfe die fertige, flache PNG- oder JPEG-Datei vor der Weitergabe.

**Mit eigenem Modell.** Wähle ein sichtbares, entsperrtes Foto. Unter **Bilder → Lokale Bildmodelle** findest du für jede Aufgabe einen passenden Downloadlink.

| Aufgabe | Einmalig auf dem eigenen Gerät speichern | Ergebnis nach der Vorschau |
| --- | --- | --- |
| Motiv freistellen | [u2netp.onnx](https://github.com/danielgatis/rembg/releases/download/v0.0.0/u2netp.onnx) | Freigestelltes Motiv, ausgeblendetes Original und auf Wunsch eine separate Hintergrundebene |
| Text erkennen · Deutsch | [deu.traineddata](https://raw.githubusercontent.com/tesseract-ocr/tessdata_fast/87416418657359cb625c412a48b6e1d6d41c29bd/deu.traineddata) | Prüfbarer Text zum Einfügen als bearbeitbares Textfeld |
| Text erkennen · Englisch | [eng.traineddata](https://raw.githubusercontent.com/tesseract-ocr/tessdata_fast/87416418657359cb625c412a48b6e1d6d41c29bd/eng.traineddata) | Prüfbarer Text zum Einfügen als bearbeitbares Textfeld |

Wähle die gespeicherte Datei und klicke auf **Lokal ausführen**. Kontrolliere das Ergebnis und wähle **Als Ebene übernehmen**. Die Ergänzung des Hintergrunds schätzt verdeckte Bereiche aus den umgebenden Farben. Kontrolliere besonders Kanten, feine Strukturen und erkannte Zahlen.

CDESIGN lädt keine Modelle automatisch. Die Links führen zu GitHub. Die Analyse läuft in einem aktuellen Browser mit WebAssembly auf dem Gerät. Die App akzeptiert die oben verlinkten Modellversionen und prüft die Datei nach dem Auswählen. Bewahre sie für die nächste Verwendung auf und wähle sie dann erneut. Mit gespeicherter HTML- und Modelldatei funktioniert die Analyse offline, ohne API-Schlüssel und ohne Begleitdienst.

**English quick start.** Switch to **EN**. Open **Elements → Creative tools** for photo colors, font pairings, icons, patterns and device frames. Select an unlocked photo and open **Images → Local image models**. Choose a task, download the matching file once and select it from your device each time. Run locally, check the preview and add the result as a layer. Retouching keeps the original in projects and team sessions. Share a checked, flattened image if the original should remain private.

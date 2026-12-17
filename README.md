# CDESIGN

**[Einzeldatei](index.html) · [Schnellstart](START-HIER.txt) · [Architektur](ARCHITEKTUR.md) · [Tests](TESTS.md)**

Öffne die heruntergeladene `index.html` per Doppelklick und gestalte ein Plakat, einen Beitrag oder eine Präsentation. Der deutsche Editor enthält 374 Vorlagen, 52 Schriftfamilien und sechs veränderbare 3D-Formen. Du kannst die Datei ohne Installation und ohne Internetverbindung benutzen.

![CDESIGN mit dem Festivalplakat FORMA, Vorlagen und Ebenen](CDESIGN-Vorschau.png)

## Vom Entwurf zur Datei

1. **Starten.** Wähle eine Vorlage oder öffne **Datei → Neues Design**. Ein Vorlagenwechsel ersetzt das aktuelle Projekt im Tab. Mit **Rückgängig** lässt es sich zurückholen.
2. **Gestalten.** Ziehe Elemente auf der Seite, skaliere sie an den Eckgriffen und drehe sie am oberen Griff. Doppelklicke auf einen Text, um ihn zu bearbeiten. Wähle auf einem kleinen Bildschirm ein Element und tippe auf **Eigenschaften**.
3. **Organisieren.** Ziehe die Ebenen in die gewünschte Reihenfolge oder verwende die Pfeile in den Eigenschaften. Über das Auge und das Schloss kannst du Ebenen ausblenden und sperren. Die Seitennummer unten öffnet die Übersicht.
4. **Sichern.** Wähle **Datei → Projekt speichern**, bevor du die Seite neu lädst oder schließt. Bewahre die heruntergeladene `.cdesign.json` auf. Sie enthält alle Seiten, eingebetteten Bilder, Texte, Ebenen und 3D-Einstellungen. **Datei → Projekt öffnen** lädt die Datei wieder.
5. **Ausgeben.** Nutze **Vorschau** zum Durchblättern und **Exportieren** für die Ausgabe.

Es gibt keine automatische Speicherung. Ein Browser kann Downloads blockieren oder nach einem Speicherort fragen. Kontrolliere vor dem Schließen, dass die Projektdatei auf deinem Gerät liegt.

## Werkzeuge

| Bereich | Möglichkeiten |
| --- | --- |
| Vorlagen | Suche, sechs Kategorien und Platzhalter zum Ausfüllen. Die 366 Canvix-Entwürfe bestehen aus 122 Grundentwürfen und je zwei Varianten. Acht weitere Motive stammen aus CDESIGN. |
| Elemente | Formen, Linien, Pfeile, Grafiken und Sticker. Farbe, Verlauf, Kontur und Deckkraft lassen sich anpassen. |
| Text | Eigene Texte, sieben Stilvorlagen, Schriften, Ausrichtung, Zeilenhöhe, Zeichenabstand und Schriftstile. |
| Bilder | PNG, JPEG oder WebP einfügen, auf die Seite ziehen oder aus der Zwischenablage übernehmen. Filter, Helligkeit, Kontrast, Sättigung, Rundung und Spiegelung. |
| 3D-Objekte | Knoten, Schleife, Ring, Blüte, Kugel oder Spirale. Wähle Farbwelt, Oberfläche und drei Drehwinkel. |
| Zeichnen | Zeichne mit Maus oder Finger. Jeder Strich erhält eine eigene Ebene. Mit Esc oder **Zeichnen beenden** wechselst du zurück. |

![Ausgewählter 3D-Knoten mit Reglern für Material, Farbe und Drehung](CDESIGN-3D.png)

## Ausgabeformate

| Datei | Umfang | Eigenschaften |
| --- | --- | --- |
| CDESIGN-Projekt | Alle Seiten | Bearbeitbare JSON-Datei mit eingebetteten Bildern. Eigenes Dateiformat für CDESIGN. |
| PNG, JPG, WebP | Aktuelle Seite | Bis zu 3× Auflösung je nach Seitenformat. PNG und WebP erlauben einen transparenten Seitenhintergrund. |
| SVG | Aktuelle Seite | Text und Formen bleiben vektorbasiert. Die verwendeten Schriften und Bilder werden eingebettet. 3D-Objekte erscheinen als PNG. |
| PDF | Alle Seiten | Eine JPEG-Abbildung pro Seite. Texte und Formen sind Teil des Bildes. Die Seitengröße folgt 96 Pixeln pro Zoll. |

## Tastatur

Verwende auf dem Mac ⌘ und unter Windows oder Linux Strg.

| Taste | Aktion |
| --- | --- |
| ⌘/Strg + S oder O | Projekt speichern oder öffnen |
| ⌘/Strg + Z oder ⇧ + ⌘/Strg + Z | Rückgängig oder wiederholen |
| ⌘/Strg + D | Auswahl duplizieren |
| T | Text einfügen |
| Pfeiltasten | Auswahl um 1 Pixel verschieben, mit ⇧ um 10 Pixel |
| Alt beim Ziehen | Einrasten aussetzen |
| Entf oder Rücktaste | Ausgewähltes Element löschen |
| ⌘/Strg + 0 | Seite einpassen |

## Ausführen und entwickeln

Die fertige Datei liegt im Hauptverzeichnis. Für den optionalen lokalen HTTP-Betrieb genügt Node.js ab Version 22. Der Server lauscht nur auf dem eigenen Rechner und liefert nur die Einzeldatei aus.

```sh
npm start
```

Öffne [127.0.0.1:4173](http://127.0.0.1:4173). Ein anderer Port lässt sich über `PORT` einstellen.

Für einen Neubau installierst du einmal die in `package-lock.json` festgelegten Abhängigkeiten. Bearbeite die Dateien unter `src/`. Der Build erzeugt `index.html` im Hauptverzeichnis neu.

```sh
npm ci
npm run build
npm test
```

Die [Browserprüfung](TESTS.md) läuft mit Playwright. Die Anwendung selbst benötigt weder npm noch eine Datenbank.

## Herkunft und Grenzen

CDESIGN verwendet ausgewählte Module und Vorlagen aus [Canvix](https://github.com/mir-ashiq/canvix/tree/f9ea9caf96d91226b4049f6e168d8aaa1ef2d0fa). Die Einzeldatei, die deutsche Bedienung, die visuelle Gestaltung und die Dokumentation orientieren sich an [Echo](https://github.com/GodModeAI2025/Echo/tree/32fe15268be52aaa821bb3483c2ca942536b23c1). Die englischen Namen und Beispieltexte der Canvix-Vorlagen bleiben erhalten.

Die lokale Ausgabe konzentriert sich auf Grafik und mehrseitige Dokumente. Benutzerkonten, Live-Zusammenarbeit, KI-Dienste, externe Medienkataloge, Video- und PPTX-Export sind nicht enthalten. CDESIGN öffnet eigene Projektdateien. Ein vollständiger Import von Canvix-Datenbanken ist nicht vorgesehen.

Die Lizenzen findest du unter [CDESIGN](LICENSE), [Canvix](src/canvix/LICENSE) und in der Einzeldatei unter **Hilfe → Quellen und Lizenzen**.

# CDESIGN 3.0

Diese Anleitung beschreibt Version 3. [Die Anleitung zu Version 4.0](VERSION-4.md) erklärt den erweiterten Versionsverlauf, die gemeinsame Bearbeitung und die nachträgliche Änderung von QR-Codes und SVG-Farben.

[Editor auf GitHub Pages öffnen](https://godmodeai2025.github.io/CDESIGN/) · [Bedienung](README.md) · [Prüfbericht](TESTS.md)

Die Anwendung bleibt eine einzelne HTML-Datei. Alle Kernfunktionen einschließlich PDF-Import, ZIP, GIF und QR-Codes arbeiten nach dem Laden offline. Die folgenden Tabellen zeigen, wo die neuen Funktionen zu finden sind.

## Projekte und Austausch

| Ziel | Bedienung und Grenzen |
| --- | --- |
| Arbeit fortsetzen | Änderungen werden nach einer kurzen Pause in IndexedDB gesichert. Nach erneutem Öffnen erscheint **Fortsetzen**. Unter **Datei → Meine Projekte** findest du die lokalen Arbeitskopien und kannst die Automatik abschalten. Bei weiteren Änderungen nach zehn Minuten wird zusätzlich der vorherige Stand als ein rollierender Zwischenstand gesichert. |
| Projekte ordnen | In der Projektkarte auf den Ordner klicken und einen Namen eingeben. Ein leerer Name hebt die Zuordnung auf. Über **Ansicht** nach Ordner filtern oder den Papierkorb öffnen. Die endgültige Löschung benötigt eine Bestätigung. |
| PDF bearbeiten | **Datei → Öffnen** liest bis zu 100 Seiten. PDF.js rekonstruiert Textfelder. Grafiken und gescannte Inhalte werden pro Seite in ein Hintergrundbild gezeichnet. Schriftart, Farbe, Laufweite und Umbrüche können abweichen. |
| PowerPoint bearbeiten | Texte, unterstützte Bilder, Grundformen, Linien und Sprechnotizen aus PPTX lesen. Die Importprüfung zeigt die Anzahl übersprungener Objekte. Masterlayouts, komplexe Gruppen, Diagramme, Tabellen, Animationen und Spezialeffekte sind nur teilweise oder gar nicht übertragbar. |
| SVG und GIF einfügen | SVG über **Bilder** öffnen. Erkannte Hex-Farben vor der Übernahme anpassen. Das Ergebnis wird als Pixelbild eingefügt. Beim GIF-Import wird ein Standbild übernommen. |
| Seiten verwalten | Auf die Seitenzahl klicken. Die Übersicht enthält ein Namensfeld, Pfeile für die Reihenfolge und ein Auge zum Ausblenden. Ausgeblendete Seiten bleiben in der Projektdatei und werden bei der Ausgabe übersprungen. |
| Dateien wiederverwenden | **Bilder → Medienbibliothek** speichert ausgewählte Medien projektübergreifend im aktuellen Browserprofil. **Text → Eigene Schriften** unterstützt TTF, OTF, WOFF und WOFF2 bis 5 MB. Bei ausgewähltem Text wird die Schrift direkt angewendet. Die Projektdatei enthält die verwendeten eigenen Schriftdateien. |
| Seiten einzeln exportieren | **Exportieren → ZIP** enthält je Seite PNG, JPG, WebP oder SVG. Für mehrseitige Ausgaben sind Bereiche wie `1,3-5` möglich. JPG und WebP haben einen Qualitätsregler. |

Arbeitskopien sind an Herkunft und Browserprofil gebunden. Eine lokal geöffnete Datei und GitHub Pages können getrennte Bibliotheken haben. Private Fenster, Speicherknappheit und Löschen der Websitedaten können Kopien entfernen. Die zuletzt eingegebenen Zeichen können bei einem sofortigen Absturz fehlen. Für die Weiterarbeit unbedingt eine eigene `.cdesign.json` sichern. Die ältere Projektstruktur bleibt lesbar. Neue Datenfelder benötigen Version 3.

## Gestaltung und Druck

- **Elemente → Bézierpfad zeichnen** öffnet den Kurveneditor. Anker und Griffe ziehen, Punkte glätten, hinzufügen oder entfernen. Zum nachträglichen Bearbeiten eine Pfadebene wählen. Mehrere Formen gemeinsam auswählen, dann **Formen kombinieren** für Vereinigung, Differenz, Schnittmenge oder Ausschluss verwenden.
- **Elemente → QR-Code erstellen** erzeugt ein Bild mit weißem Rand. Nach starker Skalierung oder für den Druck sollte die Lesbarkeit geprüft werden.
- **Eigenschaften → Mischmodus** steuert die Verrechnung mit darunterliegenden Ebenen. Komplexe Seiten mit Mischmodi erscheinen in SVG und Office-Ausgaben als Gesamtbild. Einzelformate und eigene Schriften können ebenfalls als Bilder ausgegeben werden.
- **Textstellen formatieren** färbt eine Auswahl und schaltet Fettdruck oder Kursivschrift ein. Änderungen am Text setzen die Bereiche zurück. **Text → Suchen & Ersetzen** durchsucht alle Seiten einschließlich Notizen und Tabellen. Gesperrte Ebenen bleiben erhalten.
- **Bilder → Fotowerkzeuge** bietet Farbton, Zweitonbild und 2× oder 4× Vergrößerung mit Browserinterpolation. Für Verpixelung einen Bereich aufziehen. Bearbeitungen ersetzen die Bildquelle und lassen sich rückgängig machen.
- **Business → Marken verwalten** speichert bis zu zwölf Logos sowie eigene Schriften für Überschriften und Fließtext. **Markenpakete** lädt oder speichert die Farben, Logos und Projekt-Schriftdateien als JSON.
- **Business → Diagramm** ergänzt Kreis, Fläche, gestapelte Säulen, XY-Punkte und Fortschritt. XY benötigt eine numerische erste Spalte. Fortschritt erwartet Werte von 0 bis 100. Über **Zellen bearbeiten** lassen sich Zellen einzeln ändern sowie Zeilen und Spalten ergänzen oder entfernen.
- **Exportieren → Druck-PDF** erzeugt ein RGB-Raster mit 300 dpi bei der gewählten physischen Breite. Schnittmarken, TrimBox und BleedBox sind enthalten. Der Beschnitt verlängert die äußeren Pixel. Für randabfallende Motive und verbindliche Druckfarben empfiehlt sich eine Prüfung durch die Druckerei.

## Multimedia und Zusammenarbeit

- **Medien → Zeitleiste & Musik** zeigt Seiten, Dauer und Wellenformen lesbarer Tonspuren. Für durchgängige Musik auf einer sichtbaren Seite eine Audioebene einfügen und **Durchgehend ab Filmstart** wählen. Trimmen, Wiederholung und Ausblenden wirken bei Wiedergabe und Filmexport. Die **Sprachaufnahme** benötigt die Mikrofonfreigabe. Die Aufnahme endet spätestens nach fünf Minuten.
- **Exportieren → Animiertes GIF** bietet Kantenlänge und Bildrate. Den Tab während der Aufnahme im Vordergrund lassen. GIF enthält keinen Ton. Die Grenzen liegen bei 90 Sekunden und 115 Millionen Bildpunkten über alle Frames.
- **Medien → Referentenansicht** öffnet ein zweites Fenster für das Publikum. Im Editor bleiben Timer, Notizen und nächste Folie sichtbar. Pop-ups für die Seite erlauben.
- **Datei → Team & Kommentare** speichert Kommentare und Antworten an der aktuellen Seite. Für einen zweiten Tab im selben Browser einen Raum erstellen und den Raumcode im zweiten Tab eingeben.
- Für zwei Browserprofile oder Geräte **Direktverbindung starten**, Einladung privat austauschen und den Antwortcode zurückgeben. Die Signalisierung geschieht von Hand. Die Verbindung verwendet WebRTC ohne öffentlichen Vermittlungsserver und funktioniert bevorzugt im selben Netz. Firewalls und Router können sie blockieren. Codes können Netzwerkadressen enthalten. Nach dem Beitritt tauschen die Teilnehmer das gesamte Projekt einschließlich Medien und ausgeblendeter Inhalte aus. Nur mit vertrauten Personen verbinden. Das Limit liegt bei ungefähr 12 MB. Gleichzeitige Änderungen werden auf Ebene des Gesamtprojekts aufgelöst. Dadurch kann eine Änderung verloren gehen. Abwechselnd bearbeiten und unabhängige Kopien sichern.

## Einen Entwurf ausprobieren

1. Öffne [Design entwerfen](https://godmodeai2025.github.io/CDESIGN/?entwerfen) oder wähle **KI-Studio → Design entwerfen**.
2. Klicke auf **Beispiel einsetzen** oder gib deinen eigenen Titel ein. Unterzeile, Format und Akzentfarbe sind optional.
3. Wähle **Entwurf anzeigen**. Über **Zurück** kannst du deine Angaben ändern.
4. Mit **Entwurf übernehmen** öffnest du das Design im Editor.

Für diese Schritte brauchst du nichts zu installieren.

## Eigenen Gemini-Schlüssel einrichten

1. Öffne [KI einrichten](https://godmodeai2025.github.io/CDESIGN/?ki) oder wähle **KI-Studio → KI einrichten**.
2. Öffne [Google AI Studio](https://aistudio.google.com/apikey) mit dem gewünschten Google-Konto. Prüfe dort das Projekt und die Abrechnung. Kopiere den gewünschten Schlüssel und füge ihn in **Gemini-API-Schlüssel** ein.
3. Über **Modelle anpassen** kannst du bei Bedarf die Modellnamen für Text und Grafik, Bilder sowie Videos vorgeben. Leere Felder verwenden die angezeigten Standardwerte.
4. Wähle **Schlüssel verwenden** für den aktuellen Tab. Für spätere Besuche setze **Auf diesem Gerät verschlüsselt speichern** und vergib ein eigenes Passwort mit mindestens zwölf Zeichen. Klicke auf **Speichern**. Nach dem Neuladen öffnest du **KI einrichten** zum Entsperren.
5. Unter **Design entwerfen** kannst du einen Text- und Farbvorschlag von Gemini anfordern. **Design bearbeiten**, **Design übersetzen** und **Bild, Grafik oder Video** bieten **Gemini · eigener API-Schlüssel** an. Prüfe die Beschreibung der Daten, setze das Häkchen für Google und bestätige den Auftrag. Eine Übersetzung kann mehrere Anfragen enthalten.

**Kosten und Daten.** Für die Verwendung wird der eigene Schlüssel direkt an Google gesendet. Das [zugehörige Google-Cloud-Projekt](https://ai.google.dev/gemini-api/docs/api-key#google-cloud-projects) bestimmt Zugang und Abrechnung. CDESIGN prüft den Zugang erst beim Auftrag. Je nach Funktion werden deine Eingaben, Texte, Notizen oder Layoutangaben übertragen. CDESIGN setzt bei der [Interactions API](https://ai.google.dev/gemini-api/docs/interactions) `store` auf `false`. Für die weitere Verarbeitung gelten Googles Bedingungen.

**Aufbewahren und entfernen.** Verwende die direkte Eingabe nur auf einem vertrauenswürdigen Gerät. Während der Verwendung liegt der Schlüssel im Arbeitsspeicher der Seite. Das Passwort schützt die gespeicherte Kopie. Wähle **Jetzt sperren** oder **Schlüssel entfernen** unter **KI einrichten**. Bei einem vergessenen Passwort entferne den Eintrag und gib den API-Schlüssel erneut ein. Die Entfernung aus CDESIGN lässt den Schlüssel bei Google gültig. Einen kompromittierten Schlüssel musst du bei Google sperren. Beachte [Googles Sicherheitshinweise](https://ai.google.dev/gemini-api/docs/api-key#security). Für zentral verwaltete Schlüssel steht der lokale Begleitdienst zur Verfügung.

## Optionale KI und Bildanalyse

**KI-Studio → Design bearbeiten** nimmt Anweisungen zu bestehenden Ebenen entgegen. **Design übersetzen** verarbeitet ungesperrte Textfelder, Datenbeschriftungen, Seitennamen und Notizen. Beide Funktionen können ein unterstütztes Browsermodell verwenden. Verfügbarkeit, unterstützte Sprachen und etwaige Modelldownloads hängen vom Browser ab.

Für Apple Vision und als alternativen Zugang zu Gemini gibt es einen optionalen [lokalen Begleitdienst](scripts/companion.mjs). Öffne ein Terminal im heruntergeladenen Projektordner und starte ihn mit Node.js.

```sh
npm run companion
```

Der Dienst lauscht auf dem eigenen Gerät an `127.0.0.1:4174`. Trage den zufälligen Verbindungscode aus dem Terminal im jeweiligen Dialog ein. Manche Browser benötigen zusätzlich eine Erlaubnis für den lokalen Netzwerkzugriff. Alternativ die lokale App über `npm start` auf Port 4173 verwenden. Mit Strg+C endet der Dienst.

- **Motiv und Text trennen** verwendet [Apple Vision](scripts/vision.swift) mit Swift auf dem Mac. Für die Motivmaske ist macOS 14 oder neuer erforderlich. Wähle die Bildebene und dann Freistellen, Aufteilen oder Texterkennung. Die Teilung erzeugt komplementäre Bildmasken. Verdeckte Bereiche werden nicht nachgezeichnet. Die Texterkennung legt zusätzliche Textfelder über das Original. Prüfe deren Position besonders nach einem Zuschnitt.
- Bei **Gemini · lokaler Begleitdienst** muss `GEMINI_API_KEY` in der Umgebung des lokalen Prozesses gesetzt sein. Der Schlüssel gehört weder in die HTML-Datei noch in ein Projekt oder das Repository. Erst die bestätigte Aktion überträgt die angegebenen Daten an Google. Für Bearbeitung werden Text und Layout, für Übersetzung Textabschnitte und für Generierung die Beschreibung gesendet. Es können Gebühren anfallen.
- **Bild, Grafik oder Video** nutzt die Gemini-Schnittstelle für [Bildgenerierung](https://ai.google.dev/gemini-api/docs/image-generation), [Text und Pfade](https://ai.google.dev/gemini-api/docs/text-generation) oder [Video](https://ai.google.dev/gemini-api/docs/omni). Modellnamen lassen sich über `CDESIGN_TEXT_MODEL`, `CDESIGN_IMAGE_MODEL` und `CDESIGN_VIDEO_MODEL` konfigurieren. Ein generiertes Bild oder Video wird als Medienebene eingefügt, eine Grafik als bearbeitbarer Pfad. Modellzugang, Inhaltsprüfung und Antwortzeiten hängen vom Anbieter ab.

## Erweiterungen

**Datei → Erweiterungen** bietet eine Beispiel-Datei zum Herunterladen. Plugins sind lokale JSON-Rezepte mit bis zu 40 Schritten. Sie wirken auf die Auswahl oder auf alle ungesperrten Ebenen. Unterstützt werden `set`, `add`, `multiply` und `replace`. Zulässige Felder und die Prüfung stehen in [ops.js](src/ops.js). Es wird kein fremdes JavaScript ausgeführt.

```json
{
  "format": "CDESIGN-plugin",
  "version": 1,
  "name": "Titel vergrößern",
  "steps": [
    {"type": "text", "op": "multiply", "key": "fontSize", "value": 1.1}
  ]
}
```

Die [neun MCP-Werkzeuge](MCP.md) unterstützen zusätzlich das Prüfen, Ändern, Zurücksetzen, Anzeigen und Exportieren bestehender Projektdateien.

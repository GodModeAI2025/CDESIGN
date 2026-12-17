# CDESIGN 4.0.1

**[CDESIGN öffnen](https://godmodeai2025.github.io/CDESIGN/) · [Schnellstart](START-HIER.txt) · [Prüfbericht](TESTS.md)**

Öffne das Startplakat NOVA und wähle **Datei → Formatvarianten**. Die Vorschau zeigt sofort, wie sich das Plakat als Story, quadratischer Beitrag und Folie verändert. Du kannst alle drei Kopien anlegen und im Original weiterarbeiten.

![Drei Vorschauen von NOVA im Dialog für Formatvarianten](CDESIGN-Formate.png)

## Was sich mit 4.0.1 ändert

| Wenn eine Aktion grau ist | So wird sie verfügbar |
| --- | --- |
| Fotowerkzeuge, Freistellen oder Text erkennen | Wähle ein einzelnes, entsperrtes Bild aus. Fülle einen leeren Rahmen zuerst. Für die zusätzliche Motiv- und Texterkennung brauchst du den [lokalen Mac-Dienst](VERSION-3.md). |
| Format anwenden | Wähle zuerst **Format kopieren**. Wähle dann eine entsperrte Ebene mit einem anderen Format. Formen sind untereinander kompatibel. |
| Schrift biegen | Einzelstile lassen sich mit der Biegung nicht kombinieren. Wenn du sie erhalten willst, dupliziere das Textfeld. Entferne auf der Kopie über **Textstellen formatieren → Einzelformate entfernen** die Einzelstile. |
| Logo entfernen oder einfügen | Lade unter **Business → Marken verwalten** ein Logo. Bei mehreren Logos wähle das gewünschte Bild aus. |
| Erweiterung deinstallieren | Wähle eine selbst installierte Erweiterung aus. Das integrierte Beispiel bleibt verfügbar. |
| Vorschau, Wiedergabe und Export | Öffne die Seitenübersicht unten auf der Arbeitsfläche. Blende mindestens eine Seite ein. Wähle für ein einzelnes Bild eine sichtbare Seite. Das Projekt kannst du jederzeit speichern. |
| Aktuellen Stand senden | Warte, bis die Verbindung hergestellt und ein vorheriger Abgleich bestätigt wurde. |

Effekte und Schatten sind auch bei Text mit einzelnen Wortstilen sichtbar. Eigene Wortfarben haben Vorrang vor dem Verlauf. Bei Hohlschrift stellt die Effektfarbe die Kontur ein. Vor dem Übersetzen weist CDESIGN auf betroffene Einzelstile hin. Die Grundformatierung bleibt erhalten.

Die Zeitleiste zeigt geänderte Zeitbereiche sofort. Wenn du in der Vorschau weiterblätterst, startet die Referentenansicht bei der gezeigten Folie. Beim ZIP-Export hängt die Bildqualität vom gewählten Unterformat ab. Für SVG entfällt die Rasterauflösung.

## 1. Änderungen und Formatierungen erhalten

### Zwei Personen bearbeiten ein Projekt

1. Sichere in beiden Fenstern offene Arbeiten über **Datei → Projekt speichern**. Beide Seiten brauchen CDESIGN 4.0.
2. Öffne **Datei → Team & Kommentare**. Für zwei Tabs im gleichen Browserprofil wähle **Raum für Tabs erstellen**. Gib den Raumcode im zweiten Tab unter **Empfangenen Code einfügen** ein und wähle **Sitzung beitreten**. Der zweite Tab lädt das Projekt des ersten.
3. Ändert zum Beispiel den Titel im ersten Tab und verschiebt im zweiten das Foto. CDESIGN führt beide Änderungen zusammen. Auch eine neue Farbe und eine neue Position derselben Ebene können zusammen übernommen werden.
4. Ändern beide gleichzeitig denselben Wert unterschiedlich, öffnet sich beim Gastgeber **Gleichzeitige Änderungen**. Wähle für jedes betroffene Feld **Hier** oder **Gegenseite** und dann **Auswahl übernehmen**. Schließt du den Dialog ohne Auswahl, bleiben beide Kopien getrennt. Sichere sie einzeln.

Für getrennte Browserprofile gibt es die [Direktverbindung](VERSION-3.md). Sie funktioniert am besten im selben Netz und benötigt den privaten Austausch von Einladung und Antwort. Die Sitzung überträgt das gesamte Projekt einschließlich Medien und ausgeblendeter Inhalte. Verbinde dich nur mit vertrauten Personen. Das Limit liegt bei ungefähr 12 MB. Ein Projektwechsel beendet die Sitzung. Text und seine Zeichenstile bilden beim Abgleich eine Einheit.

### Einen älteren Stand öffnen

Bei aktiver Autosicherung legt CDESIGN nach Änderungen im Abstand von mindestens zehn Minuten die vorherige Fassung ab. Bis zu zwölf Stände bleiben im aktuellen Browserprofil. Öffne **Datei → Meine Projekte**. Sobald ein älterer Stand vorliegt, siehst du an der Projektkarte das Uhrsymbol **Versionsverlauf**. Wähle das Datum und **Als Kopie öffnen**. Die aktuelle Fassung bleibt erhalten.

Das Löschen der Websitedaten kann den Verlauf entfernen. Bewahre wichtige Projekte zusätzlich als `.cdesign.json` auf.

### Namen in einer Serie hervorheben

Schreibe `Hallo {{name}} am See` und formatiere nur `{{name}}`. Öffne **Business → Serie aus CSV** und gib die drei Zeilen ein.

```csv
name
Eva
Alexandria
```

Auf den beiden Seiten sind genau **Eva** und **Alexandria** hervorgehoben. Markierungen auf späteren Wörtern bleiben an ihrer Position im Text.

## 2. Ein Motiv mehrfach verwenden

| Aufgabe | So geht es |
| --- | --- |
| Formate anlegen | Unter **Datei → Formatvarianten** wählst du Story (1080 × 1920), Quadrat (1080 × 1080) oder Folie (1920 × 1080). Wähle ein oder mehrere Formate und **Kopien erstellen**. Die Vorschau zeigt die aktuelle Seite. Jede Kopie enthält alle Seiten. |
| Kopien finden | Öffne **Meine Projekte → Formatvarianten** oder wähle vor dem Erstellen den ZIP-Download. Das ZIP enthält eine bearbeitbare Projektdatei pro Format. |
| Anordnung prüfen | **An neues Format anpassen** verteilt Elemente und Gruppen auf der Seite. **Proportional zentrieren** behält die Anordnung bei. Kontrolliere in beiden Fällen Umbrüche, Randabstände und Bildausschnitte. |
| Vorlage ergänzen | Aktiviere unter **Vorlagen** die Option **Als neue Seite einfügen** und klicke auf eine Vorlage. Alle Vorlagenseiten werden hinter der aktuellen Seite in die vorhandene Seitengröße eingefügt. |
| Rahmen füllen | Wähle **Bilder → Bildrahmen einfügen** und eine Form. Ziehe ein Foto auf den Rahmen oder klicke auf **Bild auswählen**. Mit **Bild austauschen** bleiben Form, Größe und Position erhalten. Ein leerer Rahmen erscheint im Export als Platzhalter. |
| Format übertragen | Markiere eine Ebene und wähle in den Eigenschaften **Format kopieren**. Wähle eine oder mehrere entsperrte Ebenen des gleichen Typs und **Format anwenden**. Zwischen Formen kannst du zum Beispiel Farbe und Kontur eines Rechtecks auf einen Kreis übertragen. Inhalte und Position bleiben am Ziel erhalten. |

## 3. Grafiken und Dokumente weiterbearbeiten

- **QR-Code** erstellen über **Elemente → QR-Code erstellen**. Wähle später die Ebene und **QR-Code bearbeiten**. Ändere Adresse oder Text sowie Vorder- und Hintergrundfarbe. Prüfe den Code am besten noch einmal in der geplanten Druckgröße mit deinem Smartphone.
- **SVG-Grafik** über **Bilder → Bild einfügen** laden. Wähle die Ebene und **SVG-Farben ändern**. Bis zu 32 erkannte Hex-Farben mit drei oder sechs Stellen lassen sich austauschen. CDESIGN merkt sich die bereinigte SVG-Quelle im Projekt. Einzelne Pfade der Grafik lassen sich auf diese Weise nicht verändern.
- **PDF-Link** einrichten über **Eigenschaften → PDF-Link hinzufügen**. Gib eine Webadresse mit `https://` oder `http://` ein. Die Ebene wird im Bild-, Vektor- und Druck-PDF anklickbar. Zum Entfernen unter **PDF-Link ändern** das Feld leeren und übernehmen. QR-Inhalt und PDF-Link sind getrennte Einstellungen.
- **PDF oder PowerPoint** über **Datei → Öffnen** importieren. Bei PDF übernimmt CDESIGN erkennbare Schriftarten, Schriftschnitte und Textfarben. Bei PowerPoint berücksichtigt es zusätzlich gemischte Zeichenstile und Platzhalter aus dem Folienlayout. Für fehlende Schriften wählt es eine lokale Ersatzschrift. Prüfe komplexe Layouts und Zeilenumbrüche vor der Weitergabe.

Speichere zum Weiterbearbeiten die **Projektdatei**. In älteren Projekten liegen QR-Codes und SVG-Grafiken teilweise nur als Bild vor. Lege solche QR-Codes einmal neu an und importiere die ursprünglichen SVG-Dateien erneut. Auch die Fotowerkzeuge ersetzen die bearbeitbare Quelle durch ein Pixelbild. Dupliziere die Ebene vorher, wenn du die Quelle behalten möchtest.

Die Einzeldatei enthält weiterhin den Editor, Three.js, Vorlagen und Schriften. Für die neuen Werkzeuge wird kein KI-Zugang benötigt. Den optionalen eigenen Gemini-Schlüssel verwaltest du unter [KI einrichten](https://godmodeai2025.github.io/CDESIGN/?ki).

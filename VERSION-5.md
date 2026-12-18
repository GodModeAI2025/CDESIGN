# CDESIGN 5.0

**[Editor öffnen](https://godmodeai2025.github.io/CDESIGN/) · [Schnellstart](START-HIER.txt) · [Prüfbericht](TESTS.md) · [Bisherige Funktionen](VERSION-4.md)**

Die Bedienung unten kannst du direkt mit dem Startplakat NOVA ausprobieren. Für die neuen Werkzeuge brauchst du weder einen KI-Schlüssel noch ein Benutzerkonto.

## 1. Befehle finden und Änderungen zurücknehmen

**Drücke ⌘ K am Mac oder Strg K unter Windows und Linux.** Auf dem Handy öffnest du **Datei → Befehle suchen**. Auf großen Bildschirmen steht die Lupe neben „Datei“.

Gib etwa „Format“, „PDF“ oder „Bild zuschneiden“ ein. Die Pfeiltasten wechseln zwischen verfügbaren Treffern. Drücke die Eingabetaste oder klicke den Befehl an. Bei ausgegrauten Treffern steht, welche Auswahl oder Einstellung du brauchst. Mit Esc schließt du die Suche.

![Die Befehlssuche zeigt die verfügbaren Formate und erklärt, welche Auswahl für andere Aktionen nötig ist](CDESIGN-Suche.png)

| Ich möchte … | So geht es |
| --- | --- |
| Mehrere Elemente markieren | Klicke neben die Elemente auf eine freie Stelle der Seite und ziehe mit gedrückter Maustaste einen Rahmen auf. Die Auswahl erfasst berührte, sichtbare und entsperrte Elemente. Mit Umschalt erweiterst du die Auswahl. |
| Einen passenden Befehl direkt öffnen | Klicke mit der rechten Maustaste auf eine Ebene. Auf dem Touchscreen halte den Finger kurz ruhig auf dem Objekt. Über **Alle Befehle suchen** erreichst du alle weiteren Befehle. |
| Ein Detail prüfen | Ziehe auf der Arbeitsfläche zwei Finger auseinander. Das Symbol zum Einpassen unten zeigt wieder die ganze Seite. |
| Den Zustand vor einer Änderung wiederfinden | Öffne **Datei → Meine Projekte** und klicke am Projekt auf das Uhrsymbol. Wähle im **Versionsverlauf** den gewünschten Stand und dann **Als Kopie öffnen**. Nach einem Vorlagenwechsel liegt der Stand beim bisherigen Projekt. |

**Was wird gesichert?** Bei eingeschalteter Autosicherung legt CDESIGN vor einem Vorlagenwechsel, einer Formatänderung, einer Seitenlöschung und der Übernahme einer Übersetzung einen benannten Stand ab. Das funktioniert auch bei mehreren Änderungen innerhalb von zehn Minuten. Zusätzlich gibt es weiterhin zeitgesteuerte Stände. Das Browserprofil behält insgesamt bis zu zwölf Stände je Projekt.

Wenn du die Autosicherung in **Meine Projekte** ausschaltest, entfallen auch die automatischen Zwischenstände. Bei fehlendem Speicherplatz erscheint ein Hinweis. Sichere wichtige Arbeit zusätzlich über **Datei → Projekt speichern**. Die heruntergeladene Projektdatei bleibt unabhängig vom Browser erhalten.

## 2. Text, Bilder und mehrere Seiten gestalten

### Ein langer Titel soll immer in das Feld passen

1. Doppelklicke auf „NOVA“. Notiere dir die eingestellte Schriftgröße und wähle **Automatisch einpassen**.
2. Ersetze den Titel durch „Nacht der Museen“. Stelle **Maximale Zeilen** auf 1 oder 2 und ändere bei Bedarf unter **Position & Größe** die Breite und Höhe.
3. Im Hinweis siehst du die tatsächlich verwendete Schriftgröße. Gib wieder „NOVA“ ein. Die Schrift wächst bis zur eingestellten Größe, sofern der Platz reicht.

Wähle unter **Liste** eine **Aufzählung** oder **Nummerierung**. Jeder nicht leere Absatz beginnt einen neuen Eintrag. Ein automatischer Zeilenumbruch gehört zum gleichen Eintrag. Wenn feste Absätze das Zeilenlimit überschreiten, bleiben sie erhalten und ein Hinweis erklärt die Überschreitung. Zum Biegen musst du Listen, Einpassen und Einzelstile ausschalten.

Textfelder mit automatischer Anpassung oder Listen bleiben in der CDESIGN-Projektdatei bearbeitbar. In SVG, Vektor-PDF und PowerPoint erscheinen sie als Bild, damit Umbrüche und Listenzeichen gleich aussehen. In diesen Ausgaben kannst du diesen Text nicht direkt ändern oder durchsuchen.

### Fotos und Markenfarben

- Wähle ein Foto oder einen gefüllten Rahmen. Klicke in den Eigenschaften auf **Bild zuschneiden**. Ziehe einen Eckgriff nach innen oder erhöhe den Zoom. Ziehe das Foto zum Verschieben. Mit den Pfeiltasten kannst du fein nachjustieren. **Übernehmen** speichert den Ausschnitt. **Abbrechen** oder Esc verwirft den Versuch.
- Lege unter **Business → Marken verwalten** eine Marke an und wende sie an. Am Farbfeld erscheinen die Farben des Projekts unter **Marke**. Du kannst sie zum Beispiel für Text, Formen, die Endfarbe eines Verlaufs oder einen QR-Code verwenden.

### Eine Reihe von Objekten ausrichten und verteilen

1. Markiere mindestens zwei entsperrte Elemente. Öffne in den Eigenschaften **Als Raster anordnen**.
2. Wähle Spaltenzahl und Abstand in Pixeln. Die Vorschau zeigt die neue Anordnung. Wenn der Platz knapp wird, siehst du die Verkleinerung vor dem Anwenden.
3. Klicke auf **Anordnen**. Mit **Rückgängig** nimmst du den gesamten Schritt zurück.

![Vorschau der vier ausgewählten Formen in einem Raster mit zwei Spalten](CDESIGN-Raster.png)

Für eine Fußzeile, ein Logo oder eine Gruppe auf mehreren Seiten wählst du **Auf andere Seiten übertragen**. Anfangs sind alle anderen Seiten gewählt, einschließlich der als ausgeblendet markierten Seiten. Über **Keine** kannst du die Auswahl leeren und nur die benötigten Ziele ankreuzen. **Auswahl kopieren** legt auf jeder Zielseite eine unabhängige Kopie in gleicher Position an. Die Quellseite bleibt erhalten.

## 3. Gemeinsam am Motiv arbeiten

1. Wähle ein Element aus und öffne **Datei → Team & Kommentare**. Die ausgewählte Ebene ist als Ziel voreingestellt. Für einen festen Ort klicke auf **Punkt wählen** und tippe auf das Motiv. **Ganze Seite** erstellt einen allgemeinen Kommentar.
2. Trage Namen und Kommentar ein. Klicke auf **Kommentieren**. Eine nummerierte Markierung öffnet die zugehörige Diskussion. Wenn du das kommentierte Element verschiebst, folgt ihm die Markierung.
3. Mit **Antworten** und **Erledigen** bearbeitest du die Rückmeldung. Wähle **Erledigt** oder **Alle**, wenn du einen abgeschlossenen Kommentar **Wieder öffnen** möchtest.
4. Zum gemeinsamen Bearbeiten in zwei Tabs desselben Browserprofils wähle **Raum für Tabs erstellen**. Gib den Code im zweiten Tab unter **Empfangenen Code einfügen** ein und wähle **Sitzung beitreten**. Für zwei getrennte Browser gibt es **Direktverbindung starten** mit privatem Austausch von Einladung und Antwort.

In einer aktiven Sitzung zeigen die Zeiger und Auswahlrahmen auf derselben Seite, woran die andere Person arbeitet. Bei unterschiedlichen Änderungen am selben Wert entscheidet der Gastgeber. Verlasse die Verbindung mit **Sitzung beenden**.

Die Sitzung teilt das Projekt samt Medien und Kommentaren. Speichere offene Arbeit vor dem Beitritt. Zeiger und Auswahl bleiben flüchtig. Kommentare werden in der Projektdatei gespeichert. Beim Bild-, Dokument- und Videoexport bleiben die Markierungen unsichtbar. Für gemeinsame Arbeit sollten beide Seiten Version 5.0 verwenden.

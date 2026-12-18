# Prüfbericht

Geprüft am 18. Dezember 2026 unter macOS mit Node.js 24.19.0, npm 11.17.0, Playwright 1.66.0 und lokal installiertem Google Chrome.

## Version 6.0

Die getestete Einzeldatei umfasst 16.567.423 Bytes. SHA-256 `92b4ac9638388b51d47cc11dbad8992a5b3e1fe62d77fbf2a917f092f3a9610b`. Die Tests liefen lokal mit Chrome. Die automatisierten Projekt-, Server- und MCP-Tests meldeten 43 bestandene Fälle und keine ausgelassenen Fälle.

| Prüfung | Beobachtung |
| --- | --- |
| [Dateimenü und Werkzeugbereiche](tests/menu-sections.mjs) | Je 16 Dateibefehle und neun Bereiche auf dem Desktop und in der Touch-Emulation. 50 von 50 Aufrufen bestanden. |
| [Befehlssuche](tests/commands5.mjs) | Alle 103 festen und drei auswahlabhängigen Befehle wurden im passenden Zustand ausgeführt. Bei 38 kontextabhängigen Sperren wurde der Grund geprüft. |
| [Werkzeugbefehle](tests/menu-actions.mjs) | 37 verschiedene Aktionen mit Prüfung des zugehörigen Dialogs, Fensters, Dateiwählers oder der Projektänderung. Dazu kommen [137 Einfügekacheln](tests/insert5.mjs) und [14 Prüfungen der sichtbaren Bildwirkung](tests/menu-text-check.mjs) ohne Abweichung. |
| [Textexport](tests/export6.mjs) und [Nummerierung](tests/text5.mjs) | Nummerierte Absätze im Folien-XML, SVG-Textspannen und durchsuchbarer PDF-Text. Eine Aufzählung mit gemischten Stilen und automatischer Einpassung wurde nach dem PPTX-Export in CDESIGN wieder geöffnet. Beide Textzeilen mit Umlauten ließen sich aus dem Vektor-PDF lesen. |
| [Gestaltung](tests/creative6.mjs) | Je sechs Farbpaletten und Schriftpaare mit unterschiedlichen Vorschauen, aus einem Bild abgeleitete Farben nur auf Seite 2, Schriftwechsel auf beiden Seiten, sechs Muster und vier Geräterahmen. Alle 562 Symbolpfade sind verschieden und messbar. Die Suche und das Einfügen wurden an Beispielen geprüft. |
| [Marken](tests/brand6.mjs) und [Arbeitsabläufe](tests/workflows6.mjs) | Bis zu 24 Farben, Schutz vor einfarbiger Anwendung, zwei Logos und aktive Auswahl, ungenutzte und abgewählte Schriftdateien ausgeschlossen, fehlende Schriften bewusst ersetzt. Sechs Stil- und vier Formatfilter, zwei Ebenen per Ziehen und per Klick verschoben und getrennte Gruppen auf einer duplizierten Zielseite. |
| [Designcheck](tests/features.test.mjs) | Geerbte und einzeln gesetzte Textgrößen, überlappende Stile und gesperrte Ebenen. Im Editor wurden zwei Korrekturen gemeinsam zurückgenommen. |
| [Retusche](tests/retouch6.mjs) | Entfernen, Verpixeln, Wiederherstellen, Originalvergleich, Strichverlauf, Zoom, Zweiton, Speichern, Öffnen und Touch-Eingabe. |
| [Lokale Modelle](tests/local-models6.mjs) | Falsche Datei abgewiesen. Nach dem Start wurde der Browser offline geschaltet. Die deutschen und englischen Tesseract-Daten erkannten „NOVA 2026“. U²-Netp lieferte eine Maske mit transparenten und deckenden Bereichen. Das Projekt enthielt Motiv, Hintergrund und das ausgeblendete Original. |
| [Verbindungen](tests/connections.mjs) und [WebRTC](tests/direct.mjs) | Apple Vision hat Text erkannt und das Motiv getrennt. Der erste Lauf überschritt die ursprüngliche Wartezeit von 45 Sekunden. Die Prüfung wartet jetzt auf den lokalen Begleitdienst und zeigt einen Fehler sofort an. Eine WebRTC-Direktverbindung zwischen getrennten Chrome-Profilen auf demselben Mac war erfolgreich. |

Die Prüfgruppen überschneiden sich. Die Menüläufe prüfen die erreichbaren Befehle und deren jeweiliges Ziel. Für die genannten Arbeitsabläufe prüfen zusätzliche Tests gespeicherte Inhalte, Pixel oder Exportdateien. Die Mobiltests verwenden Chrome-Emulation. Die Tests umfassen weder eine Abnahme auf physischen Mobilgeräten noch eine Kontrolle in Microsoft PowerPoint selbst. Die Gemini-Antworten und das Mikrofon wurden simuliert. Die lokale Modellprüfung misst keine allgemeine Erkennungsqualität.

## Sprachwechsel, rechtliche Angaben und Quellen

`npm run test:legal` startet [die Prüfung der Direktlinks](tests/legal.mjs) und [den Sprachtest](tests/language.mjs). Mit `CDESIGN_URL` laufen dieselben Prüfungen gegen die veröffentlichte Website. Der Test nutzt isolierte Chrome-Profile für Desktop und Touch-Emulation.

- Der Direktaufruf von Impressum, Datenschutz, KI-Hinweisen und Lizenzen wird mit und ohne JavaScript geprüft. Die vier Texte dürfen keine zusätzliche Anfrage auslösen. Bei aktivem JavaScript wird auch geprüft, dass der Direktaufruf keine Projektdatenbank öffnet.
- Beim Start des Editors prüft der Test die geladenen 52 Schriftfamilien, sämtliche eingebetteten WOFF2-Quellen und die Beschränkung der erlaubten Schriftquellen. Beim Öffnen des Editors, der Rechtstexte und der KI-Einstellungen werden zusätzliche Netzwerkanfragen erfasst. Externe Links und aktiv beauftragte Gemini-Aufrufe sind davon ausgenommen.
- Der Test prüft die GitHub-Verweise und die eingebetteten Lizenztexte. Er wechselt in geöffneten Artikeln und Dialogen zwischen DE und EN, vergleicht die Menütexte und zugänglichen Beschriftungen und öffnet alle neun Werkzeugbereiche auf Englisch.
- Ein Testprojekt erhält den Namen „Datei“ und den Ebenentext „Impressum“. Der Test prüft beide nach dem Sprachwechsel auch in der heruntergeladenen Datei. Die englische Befehlssuche, die Rückkehr zur deutschen Beschriftung sowie Rückgängig und Wiederholen sind abgedeckt.
- Die Prüfung belegt technische Eigenschaften der getesteten Fassung. Sie umfasst keine rechtliche Freigabe und keine live abgerechneten KI-Aufträge.

## Ergebnisse

| Prüfung | Beobachtung |
| --- | --- |
| Build | Die erzeugte Einzeldatei enthält 52 Schriftfamilien sowie die Lizenzhinweise. |
| Modell, lokaler Server und MCP | 43 Tests einschließlich [v3.test.mjs](tests/v3.test.mjs) und [v4.test.mjs](tests/v4.test.mjs) bestanden. |
| Vorlagen | 374 eindeutige Entwürfe mit 434 Seiten und 5.155 Elementen durchliefen den Speichern-Öffnen-Vergleich. |
| Galerie | Der Test hat die Liste im Browser durchlaufen und für alle 374 Vorlagen ein Canvas mit positiver Breite und Höhe festgestellt. |
| Bearbeitung | Ziehen und Vergrößern mit der Maus, Farbfeld und Hex-Eingabe, Ebenen, Sperren, Sichtbarkeit, Text, Freihandzeichnung, Größenwechsel und Platzhalter funktionierten. |
| 3D | WebGL2, Formwechsel, Wechsel der Farbwelt, Drehung und Rückgängig/Wiederholen bestanden. In einem zweiten Browserkontext wurde WebGL2 deaktiviert. Dort waren die farbigen Pixel der CPU-Darstellung sichtbar. |
| Dateien | Ein PNG wurde exportiert, wieder eingefügt und gefiltert. Das Projekt wurde als Datei gespeichert, nach einem Seitenwechsel wieder geöffnet und mit dem gespeicherten Design verglichen. |
| Export | PNG-Abmessungen, JPG- und WebP-Kennungen, SVG als XML mit eingebettetem Bild und maskierten Sonderzeichen sowie PDF-Kopf, Seitenzahl und Abschluss wurden geprüft. |
| Netzwerk | Beim Start per Datei und auf dem lokalen Server beobachtete der Test keine externen HTTP- oder HTTPS-Anfragen. |
| Mobilansicht | Touch-Emulation in Chrome bei 390 × 844 Pixeln mit Auswahl, Eigenschaften, Rückgängig und Vorlagenwechsel. |
| Grafik und Daten | Auswahl per Umschalttaste, Gruppenbewegung per Maus, Auflösen, Raster, Tabellen, Linien- und Ringdiagramm, Markenlogo, lokale Vorlage, Texteffekt, Schatten, CSV-Serie und Bildmaske. |
| Dokumentexport | Der Test liest das PPTX-Paket, prüft die Beziehungsziele und löst die Verweise auf eingebettete Bilder und Notizen auf. Das Vektor-PDF enthält Textoperatoren und eingebettete Schriftteile. |
| Entwürfe | Die lokale Variante des Designassistenten und ein OpenTempl-Beispiel wurden in bearbeitbare Projekte übernommen. Der MCP-Test verwendet eine stdio-Verbindung mit dem offiziellen SDK und ruft mit `MCP_RENDER=1` alle neun Werkzeuge einschließlich PNG-Vorschau und PPTX-Export auf. |
| Film | FFmpeg erzeugte ein Testvideo und eine Sinus-Tonspur. Import, Zuschnitt, Speichern, Öffnen, Animation, Wiedergabe und Export liefen in Chrome. FFmpeg erkannte VP9 und Opus mit einem messbaren Audiosignal. |

## Historische Prüfung von Version 5.0

Der zweisprachige Build mit dem aktualisierten Hinweis zum zentralen Impressum enthält 10.920.124 Bytes. Die SHA-256-Prüfsumme der eigenständigen HTML-Datei lautet `bc871d2cb694fc4101288eae63de11c6204f8b27744a9256ab18ed39090e3a1e`.

| Prüfung | Umfang und Prüfkriterium |
| --- | --- |
| [Datei und Bereiche](tests/menu-sections.mjs) | Jeder der 16 Dateibefehle und jeder der neun Werkzeugbereiche wird mit der Maus und in der mobilen Touch-Emulation geöffnet. Der Abgleich mit dem ausgelesenen Menü erkennt fehlende und zusätzliche Einträge. 50 von 50 Aufrufen bestanden. |
| [Befehlssuche](tests/commands5.mjs) | 100 feste Befehle und drei zusätzliche Befehle der Auswahl. Die Menge der ausgeführten Aktionen wird mit dem ausgelesenen Inventar verglichen. 36 Befehle waren in mindestens einem geprüften Zustand gesperrt und zeigten einen Hinweis. Geprüft werden unter anderem der Zeitfortschritt im Film, das Präsentationsfenster nach dem Start und das Beenden der simulierten Audioaufnahme. |
| [Werkzeuge](tests/menu-actions.mjs) | 34 unterschiedliche Befehle mit Dialog, Fenster, Dateiauswahl oder Projektänderung. Der Test prüft auch die Abhängigkeiten der ZIP-Formate und beide Wiedergabe- und Exportbefehle bei ausgeblendeten Seiten. |
| [Einfügen](tests/insert5.mjs) | Alle 137 Kacheln für sieben Formen, 21 Grafiken, 96 Sticker, sieben Textstile und sechs 3D-Modelle werden über den Editor angeklickt und mit gespeicherten Werten verglichen. Hinzu kommen sechs 3D-Paletten und drei Oberflächen. |
| [Auswahl und Pfade](tests/selection5.mjs) | Acht Ausrichtungen und Verteilungen, vier Formoperationen, Linien und Anker, gesperrte und ausgeblendete Ebenen, Ebenenreihenfolge, acht Filter, neun Masken und beide Spiegelungen. Der erste Projektvergleich liest die heruntergeladene Datei, Folgevergleiche lesen direkt die erzeugten Download-Daten. |
| [Bibliothek](tests/library5.mjs) | Vorlagenfilter, Suche, eigene Schrift, gespeicherte Vorlagen, Medien, Projektsicherung, Ordner, Papierkorb, Wiederherstellen und Löschen eigener Testkopien im isolierten Profil. |
| [Bedienung und Sicherung](tests/five.mjs) | Tastatur, Rechtsklick, langes Drücken, Zwei-Finger-Zoom, Auswahlrahmen, Raster, einzelne und alle Zielseiten. Drei unmittelbar aufeinanderfolgende Sicherungen werden als Kopien geöffnet und mit dem Ausgangszustand verglichen. [KI-Einstellungen](tests/ai-settings.mjs) prüft den Eintrag vor der Übersetzung. |
| [Text](tests/text5.mjs) | Ein langer Name schrumpft auch bei geänderter Feldbreite, nach dem Kürzen kehrt die Ausgangsgröße zurück. Listen, Textstile, Marken im Text, Speichern, Öffnen und Export werden geprüft. Dazu kommen [fünf Modelltests](tests/text5.test.mjs) und [14 Vergleiche der Text- und Grafikwirkung](tests/menu-text-check.mjs). |
| [Bilder](tests/images5.mjs) | Markenfarben in Farbfeldern und QR-Dialog, runder Rahmen, Eckgriff, Verschieben, Zoom, Zurücksetzen, Abbruch, Übernahme, Rückgängig und Wiederholen. Der PNG-Test misst einen Farbwechsel im tatsächlichen Bild. |
| [Team](tests/team5.mjs) | Kommentare an Ebene und Punkt, Antworten, Filter, Status, Live-Auswahl und Zeiger in zwei Tabs. [Direktverbindung](tests/direct.mjs) verwendet getrennte Profile auf demselben Rechner. [Modelltests](tests/team5.test.mjs) kontrollieren alte Kommentare, Anker und gleichzeitige Änderungen. |

Die Prüfgruppen überschneiden sich. Die Zahlen lassen sich daher nicht zu einer Gesamtzahl unabhängiger Funktionen addieren. Ein Dialogtest prüft die richtige Zielansicht. Die weitergehenden Daten- und Bildvergleiche sind in der Tabelle einzeln angegeben. Die mobile Bedienung ist in Chrome emuliert. Tests für Gemini verwenden einen Testschlüssel und simulierte Antworten. Die Verbindung wurde auf einem Rechner getestet.

## Version 4.0.1

Die geprüfte `index.html` hat 10.732.799 Bytes und die SHA-256-Prüfsumme `38fed82fb482d814015cead6567058e8dcd3983760b0124fbcc8253d85f3a957`.

`npm run test:menus` führt drei Browserprüfungen in isolierten Profilen aus. Sie gehören auch zu `npm run check`.

- [Menüs und Bereiche](tests/menu-sections.mjs) vergleicht alle 15 Befehle unter „Datei“ und neun Werkzeugbereiche mit dem erwarteten Inventar. Jeder Eintrag wird mit Maus bei 1.440 × 940 und per Touch-Emulation bei 390 × 844 Pixeln aufgerufen. Zu den Prüfungen gehören Dateiauswahl, lesbares Projekt, Umbenennen, Wiederöffnen einer Einstellung, PNG-Abmessungen und Lizenzdialog.
- [Werkzeugbefehle und Zustände](tests/menu-actions.mjs) prüft 34 verschiedene Befehle der Werkzeugleisten auf dem Desktop. Der Test unterscheidet Dialoge, Dateiauswahl, Projektänderungen und Präsentationsfenster. Er kontrolliert zusätzlich deaktivierte Befehle ohne Auswahl oder Verbindung, Logo- und Plugin-Wechsel, Tabellen- und Ankergrenzen, Texteinstellungen, Animationsoptionen, Zeitbereiche, Präsentationsstart und ZIP-Unterformate. Mit einer erzeugten Tonspur prüft er beide Wiedergabe- und Exportbefehle beim Aus- und Einblenden von Seiten sowie die Kennung der exportierten PDF-Datei.
- [Text und Grafik](tests/menu-text-check.mjs) vergleicht Bildpunkte auf Arbeitsfläche und Vorschau sowie gespeicherte Eigenschaften. Die 14 Fälle umfassen Text mit und ohne Einzelstile, Verlauf, Neon, Kontur, Hohlschrift, Schatten, Biegung, den Tabellenkopf und den Hintergrund des Fortschrittsdiagramms. Bei Biegung mit Einzelstilen werden die Sperre und ihre Erklärung geprüft. Bei 4.0 fielen neun der gezielt ausgewählten Fälle auf.
- [Tab-Sitzung](tests/sync.mjs) prüft auch manuelles Senden, Erhalt eines Kommentarentwurfs und die Aktualisierung nach Austritt des zweiten Tabs. [Direktverbindung](tests/direct.mjs) kontrolliert den Sendezustand vor und nach dem Beitritt.
- Im [Verbindungstest](tests/connections.mjs) mit `VISION_TEST=1` wurden die Texterkennung und die Motivtrennung mit dem lokalen Apple-Vision-Dienst ausgeführt. Die Testdatei war ein Bildschirmfoto des Editors. Die Antworten bei der KI-Bearbeitung, Übersetzung und Generierung waren simuliert.

Ein geöffneter Dialog belegt seine Erreichbarkeit. Die Prüfungen decken die genannten Bedienfolgen ab. Das schließt keine vollständige Prüfung aller Geräte und Anbieter ein. Für eine Prüfung der veröffentlichten Variante in isolierten Browserprofilen kann `CDESIGN_URL=https://godmodeai2025.github.io/CDESIGN/ npm run test:menus` aufgerufen werden.

## Version 4.0

- [v4.test.mjs](tests/v4.test.mjs) erzeugt zu allen 374 Vorlagen je eine Story, ein Quadrat und eine Folie. Alle 1.122 Kopien ließen sich mit korrekten Abmessungen sowie unveränderter Seitenzahl speichern und öffnen. Die Quelldateien blieben gleich. Das ist eine technische Prüfung. Die Anordnung wurde am Beispiel NOVA visuell geprüft.
- [sync.mjs](tests/sync.mjs) prüft in zwei Tabs zwei gleichzeitige Verschiebungen auf verschiedenen Ebenen. Bei widersprüchlicher Änderung derselben X-Position hat der Gastgeber den Wert der Gegenseite ausgewählt. Beide Tabs lieferten anschließend diese Position. [direct.mjs](tests/direct.mjs) prüft zusätzlich die beiden unabhängigen Verschiebungen über WebRTC zwischen zwei Profilen auf demselben Rechner.
- Im CSV-Test ist die markierte Stelle nach dem Einsetzen exakt „Eva“ und „Alexandria“. Die Modelltests decken auch eine Markierung hinter dem Platzhalter, wiederholte Platzhalter mit Emoji sowie gleichzeitiges Löschen und Bearbeiten ab.
- [four.mjs](tests/four.mjs) prüft lokale Kopien und ZIP, das unveränderte Original, eine Vorlage als Seite, Formatübertragung, Einfügen eines Fotos per Ziehen und Austausch im selben Kreisrahmen. Die Formatvorschau wurde bei 390 Pixeln Fensterbreite auf horizontales Überlaufen geprüft. Mit vorgestellter Browseruhr wurden zwei automatische Stände angelegt und der ältere als Kopie geöffnet.
- Nach erneutem Öffnen einer Projektdatei wurden QR-Adresse, Hintergrund und SVG-Farbe geändert. Apple Vision erkannte im aus dem Vektor-PDF extrahierten QR-Bild die geänderte Adresse `https://example.org/b`. Ein PDF-Test prüfte Weblinks in Bild-, Vektor- und Druck-PDF. PyMuPDF las in allen drei Dateien die vollständige Zieladresse einschließlich Klammern und Abfrageparametern aus. Abgelehnt wurden unter anderem lokale Dateipfade und Skriptadressen.
- Die Importbeispiele enthalten PDF-Text in Rot und Blau mit fetter und kursiver Schrift sowie eine PowerPoint-Folie mit vererbter Position und verschiedenen Schriftgrößen, Farben und Stilen in einem Textfeld. Bei komplexen Dokumenten können Schriften, Zeilenumbrüche und Positionen abweichen.

Der lokale 4.0-Build umfasst 10.720.521 Bytes. SHA-256 `ff89364adc0cd3e3f2bc5db358fc508e7edade8b043ce039b077780f0db93cba`. Die Tests liefen mit `SCREENSHOTS=1 MCP_RENDER=1 npm run check` und `npm run test:connections`. Der optionale Apple-Vision-Teil des Begleitdienstes war bei diesem Lauf ausgeschaltet. Externe KI-Dienste wurden simuliert.

## Version 3.0

- [ai-settings.mjs](tests/ai-settings.mjs) prüft die Symbole, die Verwendung eines zufälligen Testschlüssels im Tab, die verschlüsselte Sicherung, Neuladen, falsches Passwort, Entsperren und Entfernen. Playwright fängt die Google-Aufrufe ab und simuliert Antworten für Entwurf, Bearbeitung, Übersetzung und Vektorgrafik. Der Test prüft die Bestätigung vor der Übertragung und die Abwesenheit des Testschlüssels und Passworts in der exportierten Projektdatei.
- [studio.mjs](tests/studio.mjs) öffnet den Direktlink zum Entwurf. Die Vorschau der blauen Story „Nacht der Museen“ lässt sich verlassen und mit den gleichen Einstellungen erneut aufrufen. Nach der Übernahme wurden Format, Farbe, Titel und Unterzeile in der Projektdatei geprüft. In Chrome wurde die Bedienung zusätzlich bei 320, 390 und 1440 Pixeln Fensterbreite geprüft.
- [pro.mjs](tests/pro.mjs) erzeugt und importiert PDF, PPTX und SVG. Für NOVA wurden sieben PDF-Textfelder und fünf PowerPoint-Textfelder erkannt. Der Test prüft ebenfalls Seitenverwaltung, ZIP-Inhalt, TrimBox und BleedBox, QR-Code-Ebene, Bézierpfad, Formvereinigung, Textformatierung, Suchen und Ersetzen, eigene Schrift, Tabellenzellen, fünf neue Diagrammoptionen und Projektwiederherstellung.
- Weitere Browserprüfungen decken ein Plugin, Kommentare zwischen zwei Tabs, Zeitleiste, GIF-Kennung, zweites Präsentationsfenster, Medienbibliothek und Bildvergrößerung ab. Der QR-Code wurde als Bildebene geprüft. Eine Abnahme mit einem physischen Scanner steht aus.
- [direct.mjs](tests/direct.mjs) verbindet zwei getrennte Chrome-Profile über WebRTC auf demselben Rechner und tauscht Kommentare in beiden Richtungen aus. Der Test umfasst keine Verbindung über unterschiedliche Internetanschlüsse.
- [connections.mjs](tests/connections.mjs) verwendet ein synthetisches Mikrofon und einen lokalen Testdienst. Der Film enthielt VP9 und Opus mit messbarem Ton. Apple Vision erkannte lokal Text und trennte ein Motiv vom Hintergrund. Die Prüfung umfasst auch zwei Logos in einem Markenpaket, Ordner und Papierkorb.
- Die externen KI-Aufträge wurden mit simulierten Antworten für Text, Vektorpfad, Bild und Video geprüft. Es gab keinen kostenpflichtigen Live-Aufruf. Qualität und Verfügbarkeit eines konkreten Modells sind damit offen.

Zusätzlich wurde mit Poppler Text aus beiden NOVA-Seiten des Vektor-PDF extrahiert. Beim erneuten Öffnen der PPTX-Dateien über python-pptx ließen sich Folientexte, Bilder und Sprechnotizen lesen. Die XML-Teile wurden auf Wohlgeformtheit geprüft. Das ist keine Abnahme in Microsoft PowerPoint. Ein lokal installiertes Sprachmodell und sein Download wurden nicht getestet.

Für das Startmotiv NOVA wurden außerdem die gerenderte SVG-Datei und die erste Seite eines zweiseitigen PDF visuell verglichen. Poppler meldete zwei PDF-Seiten und PDF-Version 1.4.

Die Browserprüfung deckt konkrete Abläufe in Chrome ab. Sie ersetzt weder eine Sichtprüfung aller Vorlagen noch einen Druckabzug. Die mobile Ansicht ist emuliert. Physische Mobilgeräte, Safari und Firefox wurden nicht abgenommen.

## Prüfung auf GitHub Pages

Seit Version 4.0 vergleicht `test:four` bei gesetzter `CDESIGN_URL` die ausgelieferte HTML-Datei vor dem Browserlauf byteweise mit dem lokalen Build.

Für den [Stand vor dem neuen Entwurfsdialog](https://github.com/GodModeAI2025/CDESIGN/tree/cdf7a0bf6d401abcef6bcae8c8684f7096dc9f16) lieferte am 17. Dezember 2026 die [öffentliche Adresse](https://godmodeai2025.github.io/CDESIGN/) HTTP 200 und exakt dieselben 10.657.997 Bytes wie der lokale Build. Die SHA-256-Prüfsumme war `a0e496fb97eed8ef2f42d04a8403e8b3e1e142883b924a7aa2282dc861ea9b3d`. Der Browserlauf mit allen in `tests/pro.mjs` geprüften Abläufen bestand auch direkt auf GitHub Pages. Der HTTP-Vergleich verwendet eine eigene Anfrage, da die Datei die Größe des Chrome-Inspektorcaches für eine einzelne Antwort übersteigen kann.

```sh
CDESIGN_URL=https://godmodeai2025.github.io/CDESIGN/ npm run test:menus
CDESIGN_URL=https://godmodeai2025.github.io/CDESIGN/ npm run test:five
CDESIGN_URL=https://godmodeai2025.github.io/CDESIGN/ CDESIGN_MODELS=/pfad/zu/modellen npm run test:six
CDESIGN_URL=https://godmodeai2025.github.io/CDESIGN/ npm run test:four
CDESIGN_URL=https://godmodeai2025.github.io/CDESIGN/ npm run test:pro
CDESIGN_URL=https://godmodeai2025.github.io/CDESIGN/ npm run test:settings
```

## Nachprüfen

```sh
npm ci
MCP_RENDER=1 npm run check
VISION_TEST=1 npm run test:connections
```

Für die drei Offline-Analysen lege die [Modelldateien aus der Anleitung](VERSION-6.md) in einen Ordner und setze `CDESIGN_MODELS` auf dessen Pfad. Ohne diese Variable prüft der Modelltest die Ablehnung einer falschen Datei und überspringt die Analysen mit echten Modellen. `npm run test:six` startet alle sechs neuen Browserprüfungen.

Für `VISION_TEST=1` werden macOS 14 oder neuer, Apple Vision und Swift benötigt. Ohne diese Variable wird der Vision-Abschnitt übersprungen. Der Test für den optionalen Dienst benötigt einen freien Port 4174. `npm run check` erzeugt die HTML-Datei neu, führt die [Modell- und Servertests](tests/model.test.mjs) aus und startet danach die [Browserprüfung](tests/browser.mjs) und die [Studio-Prüfung](tests/studio.mjs). Ist FFmpeg im Suchpfad verfügbar, erzeugt der zweite Test zusätzlich Medien und prüft die Tonspur. Auf einem Mac mit Google Chrome verwendet der Test die installierte Anwendung in einem isolierten Profil. Für Playwright Chromium auf anderen Systemen kannst du vor der Prüfung `npx playwright install chromium` ausführen. Die Installation benötigt Netzwerkzugriff. Alternativ wählt `CHROME_CHANNEL=chrome` ein installiertes Chrome aus.

Für lokale Bildschirmfotos unter `test-results/` starte `SCREENSHOTS=1 npm run test:browser`. Die Tests öffnen einen temporären Port auf der Loopback-Adresse und beenden den Server am Ende.

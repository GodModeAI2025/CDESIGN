# Prüfbericht

Geprüft am 17. Dezember 2026 unter macOS mit Node.js 24.19.0, npm 11.17.0, Playwright 1.66.0 und lokal installiertem Google Chrome.

## Ergebnisse

| Prüfung | Beobachtung |
| --- | --- |
| Build | Die erzeugte Einzeldatei enthält 52 Schriftfamilien sowie die Lizenzhinweise. |
| Modell und lokaler Server | Alle 12 Tests bestanden. |
| Vorlagen | 374 eindeutige Entwürfe mit 434 Seiten und 5.155 Elementen durchliefen den Speichern-Öffnen-Vergleich. |
| Galerie | Der Test hat die Liste im Browser durchlaufen und für alle 374 Vorlagen ein Canvas mit positiver Breite und Höhe festgestellt. |
| Bearbeitung | Ziehen und Vergrößern mit der Maus, Farbfeld und Hex-Eingabe, Ebenen, Sperren, Sichtbarkeit, Text, Freihandzeichnung, Größenwechsel und Platzhalter funktionierten. |
| 3D | WebGL2, Formwechsel, Wechsel der Farbwelt, Drehung und Rückgängig/Wiederholen bestanden. In einem zweiten Browserkontext wurde WebGL2 deaktiviert. Dort waren die farbigen Pixel der CPU-Darstellung sichtbar. |
| Dateien | Ein PNG wurde exportiert, wieder eingefügt und gefiltert. Das Projekt wurde als Datei gespeichert, nach einem Seitenwechsel wieder geöffnet und mit dem gespeicherten Design verglichen. |
| Export | PNG-Abmessungen, JPG- und WebP-Kennungen, SVG als XML mit eingebettetem Bild und maskierten Sonderzeichen sowie PDF-Kopf, Seitenzahl und Abschluss wurden geprüft. |
| Netzwerk | Beim Start per Datei und auf dem lokalen Server beobachtete der Test keine externen HTTP- oder HTTPS-Anfragen. |
| Mobilansicht | Touch-Emulation in Chrome bei 390 × 844 Pixeln mit Auswahl, Eigenschaften, Rückgängig und Vorlagenwechsel. |

Für das Startmotiv FORMA wurden außerdem die gerenderte SVG-Datei und die erste Seite eines zweiseitigen PDF visuell verglichen. Poppler meldete zwei PDF-Seiten und PDF-Version 1.4.

Die Browserprüfung deckt konkrete Abläufe in Chrome ab. Sie ersetzt weder eine Sichtprüfung aller Vorlagen noch einen Druckabzug. Die mobile Ansicht ist emuliert. Physische Mobilgeräte, Safari und Firefox wurden nicht abgenommen.

## Nachprüfen

```sh
npm ci
npm run check
```

Der Befehl erzeugt die HTML-Datei neu, führt die [Modell- und Servertests](tests/model.test.mjs) aus und startet danach die [Browserprüfung](tests/browser.mjs). Auf einem Mac mit Google Chrome verwendet der Test die installierte Anwendung in einem isolierten Profil. Für Playwright Chromium auf anderen Systemen kannst du vor der Prüfung `npx playwright install chromium` ausführen. Die Installation benötigt Netzwerkzugriff. Alternativ wählt `CHROME_CHANNEL=chrome` ein installiertes Chrome aus.

Für lokale Bildschirmfotos unter `test-results/` starte `SCREENSHOTS=1 npm run test:browser`. Die Tests öffnen einen temporären Port auf der Loopback-Adresse und beenden den Server am Ende.

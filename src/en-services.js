// UI text only. Keep API model IDs, provider codes and project values untouched.
const labels = {
  // AI setup, permissions and service responses
  'KI-Hinweise': 'AI information',
  Datenschutz: 'Privacy',
  'Text und Grafik': 'Text and graphics',
  'Schlüssel entfernen': 'Remove key',
  'Google AI Studio öffnen ↗': 'Open Google AI Studio ↗',
  'CDESIGN liefert kein KI-Modell und keinen API-Schlüssel mit. Erst nach deiner Bestätigung geht der Auftrag an Google. Kosten fallen gegebenenfalls in deinem Google-Projekt an.':
    'CDESIGN includes no AI model or API key. Requests go to Google only after you confirm. Charges may apply to your Google project.',
  'KI-Hinweise und Nutzungsbedingungen': 'AI information and terms',
  'Gemini · Schlüssel entsperrt': 'Gemini · Key unlocked',
  'In diesem Browser verschlüsselt gespeichert. Der Zugang wurde beim Einrichten nicht online geprüft.':
    'Stored in encrypted form in this browser. The key was not verified online during setup.',
  'Nur für diesen Tab bis zum Neuladen. Der Zugang wurde beim Einrichten nicht online geprüft.':
    'Available only in this tab until you reload it. The key was not verified online during setup.',
  'Jetzt sperren': 'Lock now',
  Fertig: 'Done',
  'Schlüssel gesperrt.': 'Key locked.',
  'Für Gemini brauchst du einen eigenen, dafür freigegebenen API-Schlüssel. Prüfe vorab die':
    'To use Gemini, you need your own API key with access to the service. First check the',
  'Voraussetzungen für deinen Zugang': 'access requirements',
  '. Kopiere den Schlüssel aus Google AI Studio hierher.': '. Paste your key from Google AI Studio here.',
  'Gemini-API-Schlüssel': 'Gemini API key',
  'Schlüssel einfügen': 'Paste key',
  'Modelle anpassen (optional)': 'Customize models (optional)',
  'Auf diesem Gerät verschlüsselt speichern': 'Encrypt and save on this device',
  'Wähle ein eigenes Passwort für CDESIGN. Du brauchst es nach dem Neuladen zum Entsperren.':
    'Choose a password for CDESIGN. You will need it to unlock your key after reloading the page.',
  'Neues Passwort (mindestens 12 Zeichen)': 'New password (at least 12 characters)',
  'Passwort wiederholen': 'Confirm password',
  'Ohne Häkchen gilt der Schlüssel bis zum Neuladen oder Schließen dieses Tabs.':
    'Leave this unchecked to use the key only until you reload or close this tab.',
  'Dein Gemini-Schlüssel ist in diesem Browser verschlüsselt gespeichert. Gib dein CDESIGN-Passwort ein.':
    'Your Gemini key is encrypted and saved in this browser. Enter your CDESIGN password.',
  'Passwort zum Entsperren': 'Password to unlock the key',
  'Schlüssel verwenden': 'Use key',
  Speichern: 'Save',
  'Füge bitte den vollständigen API-Schlüssel ohne Leerzeichen ein.':
    'Paste the full API key without spaces.',
  'Wähle ein Passwort mit mindestens 12 Zeichen und gib es zweimal gleich ein.':
    'Use at least 12 characters and enter the same password twice.',
  'Die Einstellungen wurden in einem anderen Tab geändert. Öffne „KI einrichten“ erneut.':
    'The settings changed in another tab. Open “AI settings” again.',
  'Der Browser blockiert das Speichern. Entferne das Häkchen für die Nutzung in diesem Tab.':
    'Your browser is blocking storage. Clear the checkbox to use the key in this tab only.',
  'Gemini-Schlüssel verschlüsselt gespeichert.': 'Gemini key encrypted and saved.',
  'Gemini-Schlüssel für diesen Tab entsperrt.': 'Gemini key unlocked for this tab.',
  'Gemini-Schlüssel aus CDESIGN in diesem Browser entfernen? Der Schlüssel bei Google bleibt gültig.':
    'Remove the Gemini key from CDESIGN in this browser? The key will remain valid at Google.',
  'Schlüssel gesperrt. Löschen im Browser fehlgeschlagen.': 'Key locked. The browser could not delete it.',
  'Gemini-Schlüssel aus diesem Browser entfernt.': 'Gemini key removed from this browser.',
  'Entsperren fehlgeschlagen. Prüfe dein Passwort oder entferne den Eintrag und gib den API-Schlüssel neu ein.':
    'Could not unlock the key. Check your password or remove the saved key and enter it again.',
  'Öffne im KI-Studio „KI einrichten“ und gib deinen Schlüssel ein oder entsperre ihn.':
    'Open “AI settings” in AI Studio and enter or unlock your key.',
  'Bestätige bitte die Übertragung an Google.': 'Please confirm sending the data to Google.',
  'Abgebrochen.': 'Canceled.',
  Abgebrochen: 'Canceled',
  'Ungültiger Auftrag oder zu viel Text.': 'Invalid request or too much text.',
  'Gemini-Schlüssel fehlt.': 'Gemini key missing.',
  'Google ist nicht erreichbar. Prüfe deine Verbindung und versuche es erneut.':
    'Could not reach Google. Check your connection and try again.',
  'Google hat den Zugriff abgelehnt. Prüfe den API-Schlüssel und die Projektberechtigungen.':
    'Google denied access. Check the API key and project permissions.',
  'Das Gemini-Limit ist erreicht. Prüfe das Kontingent in Google AI Studio.':
    'Gemini usage limit reached. Check the quota in Google AI Studio.',
  'Die Antwort von Google konnte nicht gelesen werden.': 'Could not read the response from Google.',
  'Keine Textantwort erhalten.': 'No text response received.',
  'Kein kompatibles Medium erhalten.': 'No compatible media received.',
  'Verbindungscode aus dem Terminal': 'Connection code from the terminal',
  'An Google Gemini senden. Der Dienst kann Kosten verursachen.': 'Send to Google Gemini. Charges may apply.',
  'Browser · lokal': 'Browser · local',
  'Gemini · eigener API-Schlüssel': 'Gemini · your API key',
  'Gemini · lokaler Begleitdienst': 'Gemini · local companion service',
  'Die lokale KI verwendet Modelle deines Browsers. Beim ersten Einsatz kann er Modelldateien herunterladen.':
    'Local AI uses your browser’s models. It may download model files the first time you use it.',
  'Öffne im KI-Studio „KI einrichten“, um deinen eigenen Gemini-Schlüssel einzugeben oder zu entsperren.':
    'Open “AI settings” in AI Studio to enter or unlock your own Gemini key.',
  'Du nutzt KI. Prüfe das Ergebnis vor der Veröffentlichung.':
    'This feature uses AI. Check the result before publishing.',
  'Im Projektordner npm run companion starten und Verbindungscode einfügen.':
    'Run npm run companion in the project folder and paste the connection code.',
  'Bitte die Übertragung bestätigen oder lokal arbeiten.': 'Confirm sending your data or work locally.',
  'Lokalen Dienst starten und Zugriff auf 127.0.0.1 erlauben.':
    'Start the local service and allow access to 127.0.0.1.',
  'Auftrag fehlgeschlagen.': 'Request failed.',
  'Für die lokale Bildanalyse ist macOS mit Vision erforderlich.':
    'Local image analysis requires macOS with Vision.',
  'PNG erforderlich.': 'A PNG file is required.',
  'Vision konnte das Bild nicht analysieren. Prüfe macOS, Motiv und Swift.':
    'Vision could not analyze the image. Check macOS, the subject and Swift.',
  'GEMINI_API_KEY beim Start des lokalen Dienstes setzen.':
    'Set GEMINI_API_KEY when starting the local service.',
  'Verbindungscode prüfen.': 'Check the connection code.',
  'Eingabe zu groß.': 'Input too large.',

  // Photo tools, local analysis and AI tasks
  'Bitte zuerst eine entsperrte Bildebene auswählen.': 'Select an unlocked image layer first.',
  'Ausgabe zu groß. Bitte ein kleineres Bild verwenden.': 'Output too large. Use a smaller image.',
  'Ziehe auf dem Bild ein Rechteck auf, um diesen Bereich zu verpixeln. Das Ergebnis ersetzt die Bildquelle. Rückgängig bleibt möglich.':
    'Drag a rectangle over the area you want to pixelate. This replaces the source image. You can undo the change.',
  'Nach der Übernahme ist diese Ebene ein Foto. Dupliziere sie vorher, um die SVG-Farben oder den QR-Code weiter bearbeiten zu können.':
    'Applying changes turns this layer into a photo. Duplicate it first to keep the SVG colors or QR code editable.',
  'Bereiche zurücksetzen': 'Reset areas',
  Vergrößerung: 'Enlargement',
  Zweitonbild: 'Duotone',
  Tiefen: 'Shadows',
  Lichter: 'Highlights',
  'Bild aktualisieren': 'Update image',
  'Ergebnis größer als 25 Megapixel oder 10.000 Pixel.':
    'The result exceeds 25 megapixels or 10,000 pixels on one side.',
  'Lokale Bildanalyse': 'Local image analysis',
  'Motiv und Hintergrund als Ebenen': 'Separate subject and background into layers',
  'Text erkennen und als Ebenen hinzufügen': 'Recognize text and add it as layers',
  'Verwendet lokale KI von Apple Vision auf deinem Mac. Starte im Projektordner npm run companion. Für die Analyse geht das vollständige Bild an den lokalen Dienst auf diesem Gerät.':
    'Uses local AI from Apple Vision on your Mac. Run npm run companion in the project folder. The full image goes to the local service on this device for analysis.',
  Analysieren: 'Analyze',
  'Kein Text erkannt.': 'No text detected.',
  'Projekt zu groß.': 'The project is too large.',
  'Gesamtes Design übersetzen': 'Translate entire design',
  'Übersetzt ungesperrte Texte, Tabellen, Diagrammbeschriftungen, Seitennamen und Notizen. Prüfe danach Umbrüche.':
    'Translates unlocked text, tables, chart labels, page names and notes. Check line breaks afterwards.',
  Von: 'From',
  Nach: 'To',
  Übersetzungsdienst: 'Translation service',
  'Google erhält die oben genannten Inhalte aller Seiten, auch ausgeblendeter Seiten.':
    'Google receives the content listed above from all pages, including hidden ones.',
  'Beim Übersetzen dürfen die Einzelstile markierter Wörter entfallen. Die Grundformatierung der Textfelder bleibt erhalten.':
    'Allow translation to remove individual word styles. Text boxes keep their basic formatting.',
  Übersetzen: 'Translate',
  'Keine Texte gefunden.': 'No text found.',
  'Browser-Übersetzung nicht verfügbar. Verwende einen unterstützten Browser oder den optionalen Dienst.':
    'Browser translation is unavailable. Use a supported browser or the optional service.',
  'Übersetzung unvollständig.': 'Translation incomplete.',
  'Vor Übersetzung': 'Before translation',
  Änderung: 'Change',
  'Färbe die Überschriften violett und vergrößere sie um 10 %.':
    'Make the headings purple and increase their size by 10%.',
  Modell: 'Model',
  'Google erhält deinen Auftrag sowie Texte und Layoutdaten entsperrter Ebenen aller Seiten, auch ausgeblendeter Seiten.':
    'Google receives your request and the text and layout data of unlocked layers on all pages, including hidden pages.',
  'Änderungen anwenden': 'Apply changes',
  'Dein Browser bietet diese Funktion nicht an. Wähle im Feld „Modell“ Gemini oder richte es im KI-Studio ein.':
    'Your browser does not support this feature. Select Gemini under “Model” or set it up in AI Studio.',
  Ausgabe: 'Output',
  'Editierbare Vektorgrafik': 'Editable vector graphic',
  Beschreibung: 'Description',
  Zugang: 'Access',
  'Deine Beschreibung wird an Google gesendet. Die Erstellung kann einige Minuten dauern.':
    'Your description goes to Google. Generation may take a few minutes.',

  // Plugins and editing operations
  'Plugins sind geprüfte JSON-Befehle ohne Skriptzugriff. Wähle Ebenen aus oder arbeite auf allen nicht gesperrten Ebenen.':
    'Plugins use validated JSON commands with no script access. Select layers or work on all unlocked layers.',
  Werkzeug: 'Tool',
  'Beispiel · Text mit Akzent': 'Example · Accent text',
  'Beispiel herunterladen': 'Download example',
  Deinstallieren: 'Uninstall',
  Anwenden: 'Apply',
  'Lokales Plugin installieren': 'Install a local plugin',
  Installieren: 'Install',
  'Eine JSON-Datei bis 50 KB auswählen.': 'Select a JSON file up to 50 KB.',
  '1 bis 1.000 Änderungen erforderlich.': 'Provide between 1 and 1,000 changes.',
  'Ebene fehlt oder ist gesperrt.': 'Layer missing or locked.',
  'Änderung fehlt.': 'No change specified.',
  'Kein gültiges CDESIGN-Plugin.': 'Invalid CDESIGN plugin.',
  'Unbekannte Plugin-Operation.': 'Unknown plugin operation.',
  'Ungültiger Wert.': 'Invalid value.',
  'Suchtext fehlt.': 'Enter the text to find.',
  'Ergebnis zu groß.': 'Result too large.',

  // Review and collaboration
  'Aktuelle Seite': 'Current page',
  'Kommentare filtern': 'Filter comments',
  'Dein Name': 'Your name',
  'Kommentar anheften': 'Pin comment',
  'Punkt wählen': 'Pick a point',
  Kommentar: 'Comment',
  Kommentieren: 'Post comment',
  'Gemeinsam bearbeiten': 'Edit together',
  'Beide Seiten teilen das ganze Projekt einschließlich Medien und Kommentaren. Name, Mauszeiger und Auswahl sind während der Sitzung sichtbar. Nur mit vertrauten Personen verbinden. Beide benötigen CDESIGN 5.0. Vor dem Beitritt die eigene Arbeit sichern. Bei Konflikten entscheidet der Gastgeber.':
    'Both participants share the entire project, including media and comments. Your name, pointer and selection are visible during the session. Connect only with people you trust. Both participants need CDESIGN 5.0. Save your work before joining. The host resolves conflicts.',
  'Kommentar fehlt.': 'Enter a comment.',
  'Maximal 1.000 Kommentare.': 'Up to 1,000 comments allowed.',
  'Diese Ebene ist nicht mehr sichtbar. Wähle einen Punkt oder die Seite.':
    'This layer is no longer visible. Choose a point or the entire page.',
  'Ganze Seite': 'Entire page',
  'Antwort abbrechen': 'Cancel reply',
  'Punkt ändern': 'Change point',
  'Wieder öffnen und antworten': 'Reopen and reply',
  'Antwort senden': 'Send reply',
  Antworten: 'Reply',
  'Wieder öffnen': 'Reopen',
  Erledigen: 'Resolve',
  'Ganze Seite · Erledigt': 'Entire page · Resolved',
  'Keine Kommentare in dieser Ansicht.': 'No comments in this view.',
  'Noch keine Kommentare auf dieser Seite.': 'No comments on this page yet.',
  'Auf das Design tippen': 'Tap the design',
  'Bitte innerhalb der Seite tippen': 'Tap within the page',
  'Sitzung beendet.': 'Session ended.',
  'Gemeinsame Bearbeitung ist auf 12 MB begrenzt.': 'Shared projects are limited to 12 MB.',
  'Übertragung läuft noch. Bitte erneut synchronisieren.': 'Transfer still in progress. Try syncing again.',
  'Wird abgeglichen …': 'Syncing…',
  'Projekt gewechselt. Sitzung beendet.': 'You switched projects. The session has ended.',
  'Gleichzeitige Änderungen': 'Simultaneous changes',
  'Beide Seiten haben denselben Wert geändert. Wähle je Feld aus, was für alle gelten soll. Die übrigen Änderungen bleiben erhalten.':
    'Both participants changed the same value. Choose which version to keep for each field. All other changes will be preserved.',
  'Schließen beendet den Abgleich und lässt beide Kopien getrennt.':
    'Closing stops the sync and keeps the copies separate.',
  'Auswahl übernehmen': 'Apply selection',
  'Lokale Sitzung': 'Local session',
  'Der andere Tab hat die Sitzung beendet.': 'The other tab ended the session.',
  'Abgleich beendet. Deine Änderungen bleiben hier. Sichere eine Kopie.':
    'Sync stopped. Your changes are still here. Save a copy.',
  'Während des Beitritts bearbeitet. Bitte sichere die lokale Kopie und tritt erneut bei.':
    'You made changes while joining. Save a local copy and rejoin.',
  'Beide Stände bleiben getrennt. Bitte eigene Kopie sichern.':
    'The two versions remain separate. Save your copy.',
  'Zu groß für die Sitzung.': 'Project too large for this session.',
  'Direkt verbunden': 'Connected directly',
  'Aktueller Stand bestätigt.': 'Current version confirmed.',
  'Übertragung nicht möglich. Eigene Kopie sichern und Verbindung prüfen.':
    'Transfer failed. Save your copy and check your connection.',
  'Lade Projekt …': 'Loading project…',
  'Warte auf Verbindung': 'Waiting for connection',
  'Dieser Browser unterstützt keine lokalen Räume.': 'This browser does not support local rooms.',
  'Warte auf zweiten Tab': 'Waiting for second tab',
  'Warte auf Gastgeber': 'Waiting for host',
  'Dieser Browser unterstützt keine Direktverbindung.': 'This browser does not support direct connections.',
  'Direktverbindung beendet. Bitte bei Bedarf neu verbinden.':
    'Direct connection ended. Reconnect if needed.',
  'Verbindung unterbrochen': 'Connection lost',
  'Sitzung beenden': 'End session',
  'Raumcode für einen zweiten Tab': 'Room code for a second tab',
  'Einladung weitergeben': 'Share invitation',
  'Antwort an Gastgeber zurückgeben': 'Send reply to host',
  'Raum für Tabs erstellen': 'Create room for tabs',
  'Direktverbindung starten': 'Start direct connection',
  'In der Sitzung teilst du das vollständige Projekt, auch Originalmedien, ausgeblendete Seiten und Notizen. Andere können Kopien behalten.':
    'The session shares the entire project, including original media, hidden pages and notes. Others can keep copies.',
  'Direktverbindung über WebRTC ohne Vermittlungsserver, z. B. im selben LAN. Einladung und Antwort privat austauschen. Die Codes können Netzwerkadressen enthalten.':
    'Connect directly over WebRTC without an intermediary server, for example on the same local network. Exchange the invitation and reply privately. The codes may contain network addresses.',
  'Empfangenen Code einfügen': 'Paste the code you received',
  'Antwort verbinden': 'Connect using reply',
  'Sitzung beitreten': 'Join session',
  'Aktuellen Stand senden': 'Send current version',
  'Bitte warte, bis die Verbindung bereit ist.': 'Wait for the connection to be ready.',
  'Aktueller Stand gesendet.': 'Current version sent.',
  'Stand gesendet. Warte auf Bestätigung …': 'Version sent. Waiting for confirmation…',
  'Bitte den Antwortcode des Gastes einfügen.': 'Paste the guest’s reply code.',
  'Das geöffnete Design durch den geteilten Stand ersetzen und Änderungen übertragen?':
    'Replace the open design with the shared version and sync changes?',
  'Einladung prüfen.': 'Check the invitation.',

  // Timeline, microphone and presentation
  Ausgeblendet: 'Hidden',
  Ende: 'End',
  'Ausblenden (s)': 'Fade out (s)',
  'Durchgehend ab Filmstart': 'Play continuously from the start of the video',
  'Timing übernehmen': 'Apply timing',
  'Das Ende muss nach dem Start liegen.': 'The end time must be after the start time.',
  'Dauer prüfen': 'Check duration',
  'Keine lesbare Tonspur': 'No readable audio track',
  'Bis zu fünf Minuten lokal aufnehmen. Das Mikrofon wird erst nach dem Start angefordert.':
    'Record up to five minutes on your device. Microphone access is requested only when you start.',
  'Aufnahme starten': 'Start recording',
  'Ton einfügen': 'Insert audio',
  'Bitte zuerst aufnehmen und stoppen.': 'Start and stop a recording first.',
  'Aufnahme wird verarbeitet …': 'Processing recording…',
  'Die Aufnahme ließ sich nicht verarbeiten. Bitte erneut aufnehmen.':
    'Could not process the recording. Try recording again.',
  'Erneut aufnehmen': 'Record again',
  '● Aufnahme stoppen': '● Stop recording',
  'Erneut versuchen': 'Try again',
  'Mikrofon nicht verfügbar. Prüfe die Mikrofonfreigabe in deinem Browser.':
    'Microphone unavailable. Check your browser’s microphone permissions.',
  'Bitte Pop-ups für die Präsentation zulassen.': 'Allow pop-ups to present your slides.',
  'Nächste Folie': 'Next slide',
  'Keine Notizen': 'No notes',
  'Dieser Browser unterstützt keine Filmaufnahme.': 'This browser does not support video recording.',
  'Aufnahme fehlgeschlagen.': 'Recording failed.',
  'Aufnahme unterbrochen.': 'Recording interrupted.',
  'Keine Videodaten empfangen.': 'No video data received.',
  'Mediendatei oder Codec wird nicht unterstützt.': 'Unsupported media file or codec.',

  // Import, rendering and export
  'XML mit externen Definitionen ist nicht zugelassen.': 'XML with external definitions is not allowed.',
  'Ungültiges XML.': 'Invalid XML.',
  'SVG maximal 20 MB.': 'SVG files must be 20 MB or smaller.',
  'SVG fehlt.': 'No SVG found.',
  'SVG importieren': 'Import SVG',
  'Du kannst die Hex-Farben auch später an der Bildebene ändern.':
    'You can also edit hex colors later on the image layer.',
  'Keine bearbeitbaren Hex-Farben gefunden.': 'No editable hex colors found.',
  'Farben übernehmen': 'Apply colors',
  'Vorschau nicht verfügbar.': 'Preview unavailable.',
  'Maximal 100 Seiten.': 'Up to 100 pages.',
  'PDF-Bilder sind zu groß.': 'The images in the PDF are too large.',
  'Textfelder mit erkannten Farben und Schrifteigenschaften rekonstruiert. Grafiken und Scans bleiben im Hintergrund. Bitte prüfe die Ersatzschriften und Umbrüche.':
    'Text boxes were rebuilt using the detected colors and font properties. Graphics and scans remain in the background. Check the substitute fonts and line breaks.',
  'Die entpackte Präsentation ist zu groß.': 'The unpacked presentation is too large.',
  'Keine gültige PowerPoint-Präsentation.': 'Invalid PowerPoint presentation.',
  'Bitte eine Datei mit 1 bis 100 Folien wählen.': 'Choose a file with 1 to 100 slides.',
  'Folie fehlt.': 'Slide missing.',
  'Datei größer als 100 MB.': 'File exceeds 100 MB.',
  'Dokument importieren': 'Import document',
  'Datei wird lokal gelesen …': 'Reading file locally…',
  'Import größer als 100 MB.': 'Import exceeds 100 MB.',
  'Import prüfen': 'Review import',
  'Design öffnen': 'Open design',
  'Das Bild hat mehr als 25 Megapixel.': 'The image exceeds 25 megapixels.',
  'Das Bild konnte nicht geladen werden.': 'Could not load the image.',
  'Dieses Format oder diese Größe wird im Browser nicht unterstützt.':
    'This browser does not support this format or size.',
  'Ungültiger Seitenbereich.': 'Invalid page range.',
  'ZIP über 200 MB. Bitte weniger Seiten wählen.': 'ZIP exceeds 200 MB. Select fewer pages.',
  'Druckfläche zu groß. Bitte Breite verkleinern.': 'Print area too large. Reduce the width.',
  'Bitte weniger Seiten, Bilder pro Sekunde oder Pixel wählen. Maximal 90 Sekunden.':
    'Reduce the page count, frame rate or pixel dimensions. Maximum duration is 90 seconds.',
}

export default labels

const properties = {
  'Position X': 'X position',
  'Position Y': 'Y position',
  Breite: 'Width',
  Höhe: 'Height',
  Farbe: 'Color',
  Schriftgröße: 'Font size',
  Drehung: 'Rotation',
  Deckkraft: 'Opacity',
  Sichtbar: 'Visible',
  Gesperrt: 'Locked',
  Hintergrund: 'Background',
  Reihenfolge: 'Order',
  Erledigt: 'Resolved',
  Markierung: 'Pin',
}
const lookup = (map, key) => (Object.hasOwn(map, key) ? map[key] : key)
const importProblem = /^Zu viele Textabschnitte auf Seite (\d+)\.$/
const problemText = 'Too many text sections on page $1.'

export const patterns = [
  [/^Text und Grafik · (.+)$/, 'Text and graphics · $1'],
  [/^Bild · (.+)$/, 'Image · $1'],
  [
    /^Gemini meldet HTTP (\d+)\. Prüfe Schlüssel, Modell und Projekt in Google AI Studio\.$/,
    'Gemini returned HTTP $1. Check the key, model and project in Google AI Studio.',
  ],
  [/^Unzulässige Eigenschaft (.+)$/s, 'Property not allowed · $1'],
  [/^Antwort an (.+)$/s, 'Reply to $1'],
  [/^Ebene · (.+)$/s, 'Layer · $1'],
  [/^Punkt · (\d+) % \/ (\d+) %$/, 'Point · $1% / $2%'],
  [/^Offen \((\d+)\)$/, 'Open ($1)'],
  [/^Erledigt \((\d+)\)$/, 'Resolved ($1)'],
  [/^Alle \((\d+)\)$/, 'All ($1)'],
  [/^#(\d+) · Ebene · (.+) · Erledigt$/s, '#$1 · Layer · $2 · Resolved'],
  [/^#(\d+) · Ebene · (.+)$/s, '#$1 · Layer · $2'],
  [/^#(\d+) · Ebene entfernt · Erledigt$/, '#$1 · Layer removed · Resolved'],
  [/^#(\d+) · Ebene entfernt$/, '#$1 · Layer removed'],
  [/^#(\d+) · Punkt · Erledigt$/, '#$1 · Point · Resolved'],
  [/^#(\d+) · Punkt$/, '#$1 · Point'],
  [/^(.+) · Verwalten$/, (_, state) => lookup(labels, state) + ' · Manage'],
  [
    /^(Hier|Gegenseite) · (.*)$/s,
    (_, side, value) =>
      (side === 'Hier' ? 'Local' : 'Remote') +
      ' · ' +
      lookup({ Gelöscht: 'Deleted', Ja: 'Yes', Nein: 'No', Bild: 'Image' }, value),
  ],
  [
    /^Design · (.+)$/s,
    (_, path) =>
      'Design · ' +
      path
        .replace(/^Seite (\d+)/, 'Page $1')
        .replace(/^Kommentar von /, 'Comment by ')
        .replace(/ · Ebene (\d+)/, ' · Layer $1')
        .replace(/(^| · )([^·]+)$/, (_, sep, key) => sep + lookup(properties, key)),
  ],
  [/^Dauer für Seite (\d+) bearbeiten$/, 'Edit duration for page $1'],
  [/^Seite (\d+) \/ (\d+)$/, 'Page $1 / $2'],
  [
    /^(\d+) Seiten? · (\d+) Textfelder$/,
    (_, pages, boxes) =>
      pages +
      (pages === '1' ? ' page · ' : ' pages · ') +
      boxes +
      (boxes === '1' ? ' text box' : ' text boxes'),
  ],
  [
    /^(\d+) Objekte ausgelassen\. Gruppen, Masterlayouts, Tabellen, Diagramme und Spezialeffekte werden nur eingeschränkt übernommen\.$/,
    (_, count) =>
      count +
      (count === '1' ? ' object skipped.' : ' objects skipped.') +
      ' Import support is limited for groups, master layouts, tables, charts and special effects.',
  ],
  [importProblem, problemText],
  [
    /^Import fehlgeschlagen\. (.*)$/s,
    (_, reason) => 'Import failed. ' + lookup(labels, reason).replace(importProblem, problemText),
  ],
]

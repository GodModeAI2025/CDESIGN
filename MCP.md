# CDESIGN mit einem KI-Assistenten verwenden

Der Editor läuft als einzelne [HTML-Datei](https://godmodeai2025.github.io/CDESIGN/). Für die direkte Anbindung eines lokalen KI-Clients gibt es zusätzlich einen MCP-Server. Er verwendet die Standardein- und -ausgabe (stdio) und öffnet keinen Netzwerkport.

## Einrichten

Lade das Repository herunter, wechsle in seinen Ordner und installiere mit Node.js ab Version 22 die Abhängigkeiten über `npm ci`. Hinterlege in einem MCP-Client mit stdio-Unterstützung den folgenden Eintrag. Ersetze den Beispielpfad durch den absoluten Pfad zu [scripts/mcp.mjs](scripts/mcp.mjs). Falls der Client Node.js nicht findet, verwende auch für `node` den absoluten Programmpfad.

```json
{
  "mcpServers": {
    "cdesign": {
      "command": "node",
      "args": ["/Pfad/zu/CDESIGN/scripts/mcp.mjs"]
    }
  }
}
```

Der Client startet den Server. Zum manuellen Start eignet sich `npm run --silent mcp`. Der Prozess wartet dann auf MCP-Nachrichten. Mit `MCP_RENDER=1 npm test` prüft ein SDK-Client die Verbindung und alle neun Werkzeuge. Für Vorschau und Export ist Chrome oder ein installiertes Playwright Chromium erforderlich.

## Arbeitsabläufe

| Werkzeug | Verwendung |
| --- | --- |
| `search_templates` | Vorlagen mit Suchbegriffen, Größe und verfügbaren Platzhaltern ermitteln. |
| `fill_template` | Vorlage anhand des Slugs befüllen. Den Inhalt von `project` als Datei mit der Endung `.cdesign.json` speichern und im Editor öffnen. |
| `design` | Aus Titel und optionaler zweiter Zeile einen strukturierten Entwurf und einen Vorschau-Link erzeugen. |
| `review_draft` | Schritte des Entwurfs nach einer Änderung erneut anwenden, Hinweise prüfen und eine neue Vorschau öffnen. |
| `inspect_project` | Projektobjekt unter `project` übergeben und Seiten, Ebenen und Designhinweise erhalten. |
| `edit_project` | Über `changes` eine Liste von Änderungen mit `page`, `id` und `set` übergeben. Gibt Projekt und Rückgängig-Stand zurück. |
| `undo_project` | Mit `undo` den vorherigen Stand als Projekt wiederherstellen. |
| `preview_project` | Eine sichtbare Seite als PNG in einem isolierten Offline-Browser rendern. |
| `export_project` | Das Projekt als PNG, JPEG, WebP, SVG, Bild-PDF, Vektor-PDF oder PPTX im Feld `data` als Base64 ausgeben. |

Die Seitennummer beginnt bei 0. Das Limit für bestehende Projekte beträgt im MCP-Server 12 MB, für gerenderte Antworten 8 MB. Der Server liest das übergebene Projektobjekt. Der Client übernimmt das Speichern. Ein Änderungsbeispiel ist `{"page":0,"id":"titel","set":{"text":"NOVA"}}`.

Beispiel für einen Auftrag an den verbundenen Assistenten

> Erstelle mit CDESIGN ein Plakat „Sommerfest“ in Blau. Die Unterzeile lautet „Berlin · 12. Juni“. Prüfe den Kontrast und gib mir den Vorschau-Link.

Der Link enthält den Entwurf nach dem Zeichen `#`. Wer ihn erhält, kann die Inhalte lesen. Er kann auch im Browser-Verlauf erscheinen. Für vertrauliche Inhalte empfiehlt sich eine lokale Datei. Der MCP-Server hat keinen Zugriff auf offene Tabs oder die lokale Versionsbibliothek. Die Regeln des verbundenen KI-Clients für die Verarbeitung der eingegebenen Daten gelten weiterhin.

## Entwürfe ohne MCP

**KI-Studio → OpenTempl & MCP** akzeptiert die lokale Teilmenge des [OpenTempl-Formats v1](https://github.com/noah-thing/opentempl/blob/015064f1005e63563f73ebe0dfbeb84d90439bcc/mcp/recipe.ts). Nutze `start` mit Breite und Höhe, einfarbige Hex-Farben, Grundformen, Linien, Text und Seitennotizen. Die erste Seite heißt `p1`, neue Elemente werden ab `n1` nummeriert. Externe Bilder, Vorlagen-IDs anderer Dienste und beliebige SVG-Daten werden nicht geladen. Komplexe Stilattribute können entfallen. Prüfe deshalb die Vorschau. Die Übernahme ist ein einzelner Rückgängig-Schritt.

```json
{
  "v": 1,
  "title": "Sommerfest",
  "start": { "width": 1080, "height": 1350 },
  "ops": [
    { "op": "page", "id": "p1", "background": "#203dd8" },
    { "op": "add", "page": "p1", "element": {
      "type": "text", "text": "Sommerfest", "x": 60, "y": 120,
      "w": 960, "h": 180, "fontSize": 128, "fontWeight": 700, "color": "#ffffff"
    }}
  ]
}
```

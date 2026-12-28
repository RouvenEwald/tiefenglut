# Tiefenglut

Höhlenflieger für iPhone und iPad: zu zweit im Duell, gemeinsam gegen Bots oder allein.
Inspiriert vom Genre der finnischen Caveflier. Code, Grafik, Klänge und Höhlen sind eigenständig.

## Auf GitHub Pages stellen

Settings > Pages > Source „Deploy from a branch“ > `main`, Ordner `/ (root)` > Save.
Nach etwa einer Minute läuft das Spiel unter `https://<name>.github.io/<repo>/`.
Es gibt keinen Build-Schritt.

## Zu zweit

Ein Gerät eröffnet das Spiel, das andere scannt den QR-Code oder öffnet den Link.
Der öffentliche Dienst von PeerJS bringt die Geräte zusammen, danach fließen die Spieldaten
direkt (WebRTC). Klappt der direkte Weg nicht, läuft es über das Relay von PeerJS.
Beides ist kostenlos und ohne Verfügbarkeitsgarantie.

## Dateien

| Datei | Inhalt |
| --- | --- |
| `data.js` | Schiffe, Waffen, Höhlen, Bot-Stärken. Hier wird das Balancing geändert, auch die Weltgrößen (`SIZES`) |
| `world.js` | Höhlen erzeugen, Krater, Wegenetz, Felsbild |
| `welt.js` | eigene Welten: Materialien, Bauplan, Prüfung, Welten-Code |
| `editor.js` | Welten-Editor |
| `waffen.js` | eigene Waffen: Bauplan, Prüfung, Stärke-Rechnung, Zufall, Zeichnen |
| `masse.js` | Schleim (zusammenhängende Masse) und Wucherschaum |
| `hilfe.js` | Erklärungen hinter den i-Knöpfen |
| `wesen.js` | was Waffen zurücklassen und was weiterlebt: Turm, Krabbler, Schwarm, Wurm, Sand, Wurzel |
| `waffeneditor.js` | Waffen-Editor mit Schießstand |
| `sim.js` | Physik, Waffen, Bots, Regeln, Abgleich zwischen den Geräten |
| `render.js` | Zeichnen, Partikel, Anzeigen |
| `audio.js` | erzeugte Klänge |
| `net.js` | Verbindung |
| `controls.js` | Steuerung (drei Arten mit dem Daumen, eine mit dem Bewegungssensor), Lage der Knöpfe, Probierfeld |
| `main.js` | Menüs, Einstellungen, Ablauf |

Ändert sich etwas an Daten oder Regeln, `VERSION` in `data.js` erhöhen. Dann merken zwei Geräte,
wenn sie verschiedene Stände haben.

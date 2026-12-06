# Crazy_Batto Capture Studio

Projektstart für ein eigenes Windows-Aufnahmeprogramm mit Android-Fernbedienung und Stream-Deck-Steuerung. Die erste Ausbaustufe steuert OBS Studio lokal über obs-websocket-js.

## Funktionen im Projektstand

- Desktop-Oberfläche mit Szenen, Quellen, Vorschau und Aufnahmesteuerung
- TikTok-Hochformat 1080 × 1920, Querformat und Ultrawide-Profil
- Titel, Speicherort, FPS, Encoder und Dateiformat vor Aufnahmebeginn
- OBS-Quellen für Spiel, Fenster, Monitor, Kamera, Mikrofon, Capture Card, Bild, Medien und Browser
- Mikrofonpegel und OBS-Filterkette für Rauschunterdrückung, Expander, Kompressor und Limiter
- Banner/Wasserzeichen und eigenes RTMP-Streamingziel
- Android-Fernbedienung mit zeitbegrenztem Kopplungscode im lokalen WLAN
- Stream-Deck-Aktionen für Aufnahme, Pause, Live, Mikrofon und Szenen
- NSIS-Installer-Konfiguration mit EULA-Seite und Installationsordner-Auswahl

## Voraussetzungen

Windows 10/11, Node.js 24 und installierte OBS Studio Software mit aktiviertem OBS-WebSocket-Server (Standardport 4455).

## Starten

1. Im Projektstamm `npm install` ausführen.
2. Danach `npm start` ausführen.
3. In OBS unter **Werkzeuge → WebSocket-Servereinstellungen** den Server aktivieren.
4. In der App unter **Einstellungen** zu OBS verbinden.

## Bauen

- `npm run pack:win` erzeugt den Windows-x64-Installer im Ordner `release`.
- Im Ordner `mobile` mit `npm install` und anschließend `npm run build:android` eine Android-Vorabversion über Expo EAS bauen.
- `npm run pack:streamdeck` erzeugt das Stream-Deck-Pluginpaket.

Lege das Original-Logo unter `assets/Logo.webp` ab. Das Icon-Skript übernimmt es für Desktop-App, Installer, Android-App und Stream-Deck-Plugin. Ohne diese Datei wird ein austauschbares Team-Alpha-Ersatzlogo verwendet.

## Entwicklungsstand

Die Aufnahme- und Streamingfunktionen laufen derzeit über eine installierte OBS-Instanz; OBS ist in dieser Ausbaustufe die lokale Video-Engine. Pitch- und Formantverarbeitung sind noch nicht integriert. Die ASUS-GPU-Tweak-OSD-Anzeige wird über Spiel-/Fenster-/Monitoraufnahme mitgeschnitten. Die Nutzungsbedingungen in `LICENSES/EULA.txt` sind ein Entwurf.

Mehr zu technischer Recherche und Ausbau: `docs/RESEARCH.md` und `docs/ROADMAP.md`.

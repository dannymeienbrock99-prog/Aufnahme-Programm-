# Crazy_Batto Capture Studio

Crazy_Batto Capture Studio ist der Start eines eigenen Windows-Aufnahmeprogramms mit Crazy_Batto-Oberfläche, lokaler OBS-Steuerung, Handy-Fernbedienung und Stream-Deck-Aktionen.

## Was diese Vorabversion vorbereitet

- Eigenes Studio-Fenster mit Vorschau, Szenen, Quellen und Aufnahmeleiste
- Hochformat 1080 × 1920, Querformat 1920 × 1080 und Ultrawide-Profil
- Titel und Zielordner vor dem Aufnahmestart
- Bildrate und Auswahl für NVIDIA NVENC, AMD AMF, Intel Quick Sync und x264
- Start, Pause, Fortsetzen und Stop
- OBS-Quellen für Spiel, Fenster, Monitor, Webcam, Mikrofon, Capture Card/TV, Bild, Video und Browser-Overlay
- Mikrofonpegel und OBS-Filterkette aus Rauschunterdrückung, Expander, Kompressor und Limiter
- Banner oder Wasserzeichen mit einstellbarer Breite und Eckposition
- Benutzerdefiniertes RTMP-Ziel für Broadcasting
- Android-Quellprojekt mit zeitlich begrenztem lokalen Kopplungscode
- Stream-Deck-Aktionen für Aufnahme, Live, Mikrofon und Szenenwechsel
- NSIS-Installer mit auswählbarem Installationsordner und akzeptierbarer EULA

## Aufnahme-Engine

Diese erste Ausbaustufe steuert eine installierte OBS-Studio-Instanz über deren WebSocket-Server auf 127.0.0.1. Die Oberfläche, Profile, Handyverbindung und Stream-Deck-Anbindung gehören zu Crazy_Batto Capture Studio; Videoaufnahme und Broadcasting laufen vorerst in OBS.

OBS und WebSocket 5 müssen installiert und in OBS aktiviert sein. Öffne in OBS Werkzeuge → WebSocket-Servereinstellungen, aktiviere den Server und verwende den Standardport 4455. Falls du dort ein Passwort setzt, trage es in den App-Einstellungen ein. Es wird über Windows safeStorage verschlüsselt gespeichert.

## Windows starten und Installer bauen

Voraussetzungen: Windows 10/11, Node.js 24 und OBS Studio.

1. Wenn du das Original-Logo verwenden willst, lege es unter assets/Logo.webp ab. Das Icon-Skript verwendet es dann für die App, den Installer, das Handy-Projekt und das Stream-Deck-Plugin. Ohne diese Datei wird ein austauschbares schwarz-goldenes Team-Alpha-Logo verwendet.
2. Im Projektordner npm install ausführen.
3. npm start startet die Desktop-Oberfläche.
4. npm run pack:win erzeugt den Windows-x64-NSIS-Installer im Ordner release. Der Installationsassistent zeigt die Nutzungsbedingungen und erlaubt die Wahl des Installationsordners.

## Stream Deck

Nach npm install erzeugt npm run pack:streamdeck ein installierbares Stream-Deck-Paket im Ordner release. Die Aktionstasten rufen die lokale Verbindung auf 127.0.0.1:35631 auf. Die OBSBOT-Webcam-Erweiterung bleibt separat und kann neben diesem Plugin installiert werden.

## Android-Handy-App

Der Quellcode liegt in mobile. Installiere zuerst die Abhängigkeiten im Projektordner mit npm install. Wechsle dann in mobile, führe dort npm install aus und starte mit npm start. Für eine interne APK brauchst du ein eingerichtetes Expo-EAS-Konto; im Ordner mobile startest du den Build mit npm run build:android.

Aktiviere Handy-Steuerung am PC. Gib in der Handy-App die angezeigte PC-Adresse und den sechsstelligen Code ein. Der Link funktioniert nur im selben WLAN. Der Code läuft nach fünf Minuten ab; der zufällige Sitzungsschlüssel bleibt nur im Speicher der Desktop- und Handy-App. Beim Ausschalten des PC-Links werden alle Sitzungen widerrufen.

## Entwicklungsstand

Dies ist ein Quellcode-Grundgerüst für die erste Vorabversion. Der Windows-Installer und die APK sind noch nicht gebaut. Die OBS-WebSocket-Aufrufe, der NSIS-Dialog, echte Kameras, RTMP-Ausgabe, Stream-Deck-Hardware und Android-Kopplung müssen auf deinem PC mit OBS, Treibern und den jeweiligen Geräten praktisch geprüft werden.

Die Pitch- und Formantverarbeitung aus BATTO / VOICE STUDIO ist noch nicht in diese App übernommen. Die erste Audio-Filterkette nutzt OBS-Filter. Bis zum DSP-Entscheid kann die vorhandene Voice-Studio-App über VB-CABLE als Mikrofonquelle in OBS laufen.

## Quellen

- Research notes: docs/RESEARCH.md
- Feature plan: docs/ROADMAP.md
- Bestehendes OBS-Projekt: https://github.com/dannymeienbrock99-prog/Batto-OBS-Tool
- Stream-Dock-Projekt: https://github.com/dannymeienbrock99-prog/Crazy_Batto_obs_Tool_Dock
- Voice-Projekt: https://github.com/dannymeienbrock99-prog/stimme-


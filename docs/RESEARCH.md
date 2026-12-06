# Technische Recherche und Produktentscheidungen

Stand: 6. Dezember 2026

## TikTok und Format

TikToks öffentliche GitHub-Organisation enthält Entwickler-SDKs und Integrationen für TikTok-Dienste. Sie stellt keine allgemeine Desktop-Aufnahme-Engine bereit. Deshalb werden Aufnahme, Szenen und Encoding über OBS gesteuert. Für TikTok wird ein Hochformat-Profil 1080 × 1920 angeboten; ein Querformat-Profil bleibt für Spiele, YouTube und normale Videos verfügbar. TikTok beschreibt LIVE-Gaming sowohl im Hoch- als auch im Querformat.

Eine direkte TikTok-Anmeldung oder ein undokumentierter Zugriff auf TikTok LIVE Studio ist nicht Bestandteil der ersten Version. Streaming verwendet ein benutzerdefiniertes RTMP-Ziel. Ein RTMP-Schlüssel funktioniert nur, wenn TikTok ihn für das jeweilige Konto bereitstellt.

## OBS als Aufnahme- und Quellen-Engine

Die OBS-Quellenübersicht dokumentiert Spiel-, Fenster-, Monitor-, Bild-, Medien- und Gerätequellen. OBS-WebSocket stellt lokale Steuerbefehle für Szenen, Quellen, Videoeinstellungen, Aufnahme, Stream-Ziel und Vorschau bereit. Das deckt die erste technische Basis für Webcam, Mikrofon, Bildschirm, Capture Card, Bild, Video, Start/Pause/Stop und gleichzeitiges Broadcasting ab.

OBS empfiehlt für hochwertige lokale Aufnahmen MKV als robustes Containerformat und beschreibt H.264, HEVC und AV1. Die App zeigt NVENC, AMF und Quick Sync als Encoderwahl an. Bei Crazy_Battos RTX 5080 ist NVENC die naheliegende Hardware-Option. Ob ein bestimmter Codec in der installierten OBS-/Treiber-Version verfügbar ist, wird beim Anwenden sichtbar.

## ASUS GPU Tweak III OSD

ASUS dokumentiert das GPU-Tweak-OSD und seine Anzeigeoptionen. In der Recherche habe ich keine öffentliche Schnittstelle gefunden, mit der eine Drittanbieter-App das OSD direkt konfigurieren oder dessen Werte abfragen kann. Das ist eine Schlussfolgerung aus den gefundenen offiziellen Seiten, kein Beweis, dass ASUS keine interne Schnittstelle besitzt. In der ersten Ausbaustufe wird ein sichtbares OSD deshalb über Spiel-, Fenster- oder Monitoraufnahme mit aufgenommen. Ein direkter Adapter braucht eine von ASUS unterstützte Schnittstelle.

## Stream Deck und das mitgesendete OBSBOT-Plugin

Elgato dokumentiert ein SDK für eigene Stream-Deck-Plugins. Das Projekt legt dafür ein eigenes Plugin mit Aktionen für Aufnahme, Pause, Live, Mikrofon und Szenenwechsel an. Das mitgesendete OBSBOT-Webcam-Plugin bleibt eine unabhängige Erweiterung für die Kamerasteuerung und kann neben dem Aufnahme-Plugin verwendet werden.

## Frühere Crazy_Batto-Projekte

Batto-OBS-Tool enthält bereits OBS-WebSocket-Steuerung und ein Electron-/NSIS-Release-Konzept. Crazy_Batto OBS Tool Dock enthält eine modulare Dock-Adapter-Architektur. BATTO / VOICE STUDIO beschreibt Mikrofonwahl, Pitch, Formant, Gate, EQ, Kompressor und lokale Verarbeitung.

Das Voice-Studio-Repository ist mit GPL-3.0-only gekennzeichnet und führt Pedalboard ebenfalls mit GPL-3.0. Diese DSP-Quellen wurden nicht in die neue App kopiert. Die erste Version nutzt OBS-Filter; eine spätere direkte DSP-Integration braucht eine bewusste Lizenzentscheidung oder eine getrennte, kompatible Komponente.

## Offizielle technische Quellen

- OBS Sources Guide: https://obsproject.com/kb/sources-guide
- OBS Standard Recording Output: https://obsproject.com/kb/standard-recording-output-guide
- OBS Audio/Video Formats: https://obsproject.com/kb/audio-video-formats-guide
- OBS WebSocket protocol: https://github.com/obsproject/obs-websocket/blob/master/docs/generated/protocol.json
- TikTok LIVE gaming in portrait and landscape: https://newsroom.tiktok.com/new-features-bring-tiktok-magic-to-desktop?lang=en
- TikTok developer repositories: https://github.com/tiktok
- ASUS GPU Tweak III OSD support: https://www.asus.com/de/support/faq/1048435
- Elgato Stream Deck SDK: https://docs.elgato.com/streamdeck/sdk/


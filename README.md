# Crazy_Batto Capture Studio

Windows Aufnahmeoberfläche mit OBS-Anbindung, Android-Fernbedienung und Stream-Deck-Steuerung.

## Release-Paket

Das vollständige Windows-Paket wird im GitHub-Actions-Lauf „Build Windows bundle“ als ZIP bereitgestellt. Es enthält Windows-Installer, Android-App, Stream-Deck-Plugin und Quellcode. Der NSIS-Installer enthält die Anwendung vollständig und benötigt keinen separaten Laufzeitordner.

Für den Windows-Build auf diesem Rechner:

```powershell
powershell -ExecutionPolicy Bypass -File scripts/build-portable.ps1
```

Der lokale Build verwendet den vorhandenen Electron-Laufzeitordner unter `%LOCALAPPDATA%\Programs\CrazyBatto\BattoSuite` und kopiert nur die Electron-Laufzeitdateien sowie die OBS-WebSocket-Abhängigkeiten. `npm start` und `npm run pack:win` sind die Entwicklungswege, wenn die npm-Abhängigkeiten verfügbar sind.

Android-APK aus dem nativen Quellprojekt bauen:

```powershell
powershell -ExecutionPolicy Bypass -File scripts/build-android-apk.ps1
```

## Benötigte Software

OBS Studio muss installiert sein. Capture Studio startet OBS über die Schaltfläche "OBS starten & verbinden", liest Port und WebSocket-Zugang aus der lokalen OBS-Konfiguration und verbindet sich automatisch erneut. OBS übernimmt Kamera-/Bildschirmaufnahme, Encoder und RTMP-Ausgabe. Für die Handy-Fernbedienung müssen PC und Android-Gerät im selben lokalen Netzwerk sein. Stream Deck benötigt die Elgato Stream Deck Software.

Diese erste Version ist eine OBS-Steueroberfläche und kein eigener Video-Encoder. TikTok wird nicht direkt angemeldet; Streaming erfolgt über die in OBS eingerichtete Ausgabe.

## Projektübersicht

- `src`: Electron-Hauptprozess, OBS-Steuerung, Oberfläche und lokaler Fernzugriff
- `mobile/android-native`: kompakte Android-Steuerungs-App
- `mobile`: Expo-Quellprojekt
- `streamdeck`: Elgato Stream-Deck-Plugin
- `LICENSES/EULA.txt`: beim Setup angezeigte Nutzungsbedingungen
- `docs`: Recherche und Funktionsplanung

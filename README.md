# Crazy_Batto Capture Studio

Eigenständiges Aufnahmeprogramm für Windows-PCs. Es zeichnet den ausgewählten Bildschirm oder ein Spielfenster direkt auf und benötigt weder OBS noch eine OBS-Verbindung.

## Funktionen dieser PC-Version

- Bildschirm- und Fensteraufnahme, auch für Spiele
- Windows-Systemton und ein ausgewähltes Mikrofon zusammen aufnehmen
- Mikrofonlautstärke, Klangprofile und einfacher Sprachkompressor
- Webcam als Bild-im-Bild
- Hochformat 9:16, Querformat 16:9, Ultrawide oder eigene Abmessungen
- 30, 50 oder 60 FPS; Aufnahme pausieren, fortsetzen und beenden
- Titel und Speicherort vor dem Start festlegen
- Das Programm zeigt Videoformate an, die seine Electron-Laufzeit tatsächlich meldet
- Installer mit Logo, angezeigten Nutzungsbedingungen und frei wählbarem Installationsordner

Der Videoencoder wird von Electron/Chromium bereitgestellt und automatisch gewählt. Eine manuelle Auswahl von NVIDIA NVENC oder AMD AMF sowie Livestream-Broadcasting sind in dieser PC-Version nicht enthalten.

## Windows-Build

Auf dem vorgesehenen Windows-Rechner:

```powershell
powershell -ExecutionPolicy Bypass -File scripts/build-portable.ps1
powershell -ExecutionPolicy Bypass -File scripts/make-release-zip.ps1
```

`build-portable.ps1` verwendet die bereits installierte CrazyBatto Electron-Laufzeit unter `%LOCALAPPDATA%\Programs\CrazyBatto\BattoSuite` und packt sie zusammen mit der App in den Installer-Payload. Die erzeugte ZIP enthält nur das Windows-PC-Programm.

## Bedienung

1. ZIP entpacken und `Crazy_Batto Capture Studio_Setup.exe` öffnen.
2. Nutzungsbedingungen akzeptieren und den gewünschten Installationsordner wählen.
3. Bildschirm oder Spielfenster und bei Bedarf Mikrofon, Kamera und Systemsound auswählen.
4. Aufnahmetitel, Speicherort, Format und FPS festlegen und die Aufnahme starten.

Kamera- und Mikrofonzugriff erfolgt erst, wenn die Geräteliste gesucht oder eine Aufnahme gestartet wird. Aufnahmen und Einstellungen bleiben lokal auf dem PC.

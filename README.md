# Crazy_Batto Capture Studio

Windows-Aufnahmestudio mit dem Team-Alpha-Drachen, eigener Live-Vorschau und Szenen. Aufnahmen laufen lokal ohne OBS. Die Vorschau verwendet dieselbe Leinwand wie der Recorder. Auswahlrahmen und Ziehpunkte erscheinen ausschließlich im Editor.

## Szenen und Aufnahme

- Szenen anlegen, duplizieren, umbenennen und wechseln, auch während einer laufenden Aufnahme.
- Monitor, Fenster oder Spiel, Webcam oder Capture-Karte, Mikrofon, Bilder und Banner, Videodateien und Texte als Quellen kombinieren.
- Quellen mit der Maus platzieren, an den Ecken skalieren, einpassen, überlagern und sperren. Position und Größe lassen sich auch in Pixeln eingeben.
- 9:16, 16:9, 32:9 und eigene Auflösungen. Mikrofone und Tonspuren von Videodateien werden nach den aktiven Quellen gemischt. Windows-Systemton lässt sich für die Aufnahme zuschalten.
- Titel, Speicherort, Bildrate und verfügbares Videoformat vor dem Start wählen. Pause und Fortsetzen arbeiten in derselben Datei.
- Das Layout bleibt zwischen Programmstarts erhalten. Medien bleiben an ihrem ursprünglichen Speicherort. Bei fehlenden Medien oder Fenstern lässt sich die Quelle neu verknüpfen.

Der Encoder wird von der Laufzeit gewählt. Die PC-Version unterstützt lokale Dateiaufnahmen. Manuelle NVENC-/AMF-Auswahl und Livestreaming sind nicht enthalten.

## Windows-Build

Für den Build werden Node.js, die Windows-.NET-Framework-Werkzeuge und Inno Setup 6 benötigt.

~~~powershell
npm install
npm run pack:win
npm run pack:release-zip
~~~

Die ZIP in „release/desktop“ enthält den vollständigen Windows-x64-Installer und eine Kurzanleitung. Das Setup enthält die Laufzeit, zeigt die Nutzungsbedingungen und erlaubt die Wahl des Zielordners.

Für den Szenen-Regressionstest unter Windows dient „npm run verify:scenes“. Er verwendet ein temporäres Profil, virtuelle Geräte, ein erzeugtes Bild und eine lokale Testaufnahme. Der Test zeichnet weder Monitor noch echten Geräteton auf.


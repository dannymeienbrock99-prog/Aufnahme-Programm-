# Android-Fernbedienung

Die installierbare APK liegt im Release-Paket. Sie steuert die PC-App über das lokale WLAN; sie nimmt selbst weder Handy-Kamera noch Mikrofon auf.

1. OBS Studio und Crazy_Batto Capture Studio auf dem PC installieren.
2. In der PC-App „Handy-Steuerung“ einschalten.
3. Die angezeigte PC-Adresse und den sechsstelligen Kopplungscode in der Android-App eingeben. Beide Geräte müssen im selben lokalen Netzwerk sein.

Der Code läuft nach fünf Minuten ab. Die App merkt sich das Sitzungstoken nicht nach dem Schließen. Beim Ausschalten der Handy-Steuerung widerruft der PC alle verbundenen Sitzungen.

Quellcode: `android-native` (native APK) und `App.js` (Expo-Quellprojekt). Zum lokalen APK-Build dient `../scripts/build-android-apk.ps1`.

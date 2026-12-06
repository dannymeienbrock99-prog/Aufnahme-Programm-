# Android Companion

This Expo project pairs with the desktop app over the local Wi-Fi network.

1. Install OBS Studio on the PC and connect it to Crazy_Batto Capture Studio.
2. On the PC, activate Handy-Steuerung and copy the displayed IPv4 address and six-digit code.
3. Start this project with npm install and npm start, or build an internal APK with eas build --platform android --profile preview.
4. Enter the PC address and the code. The PC must stay on the same local network.

The desktop server is not opened on the network until the user activates the phone link. Pairing codes expire after five minutes, are rate-limited, and create an in-memory random token. Turning off the phone link revokes all paired sessions. The mobile app does not save that token between launches and does not send audio or video.

The APK has not been built in this first project pass. Expo SDK 58 is the current stable SDK reference used for this scaffold.

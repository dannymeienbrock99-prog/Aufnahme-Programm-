# Stream Deck integration

This folder contains a Stream Deck SDK v2 plugin source for Stream Deck 7.1 or later. It adds hardware buttons for start, pause, resume, stop, live start/stop, microphone mute and next scene.

The plugin talks only to 127.0.0.1:35631. Crazy_Batto Capture Studio starts that local bridge with the desktop app. The bridge refuses these button requests from any non-loopback network address.

Run npm install in the desktop project, then npm run pack:streamdeck. The resulting package is a Windows Stream Deck installer. OBSBOT WebCam is a separate Stream Deck plugin; it can remain installed beside these recorder actions to operate the camera.

const ACTIONS = {
  'com.crazybatto.capture.record-start': 'start-recording',
  'com.crazybatto.capture.record-pause': 'pause-recording',
  'com.crazybatto.capture.record-resume': 'resume-recording',
  'com.crazybatto.capture.record-stop': 'stop-recording',
  'com.crazybatto.capture.stream-start': 'start-stream',
  'com.crazybatto.capture.stream-stop': 'stop-stream',
  'com.crazybatto.capture.mic-toggle': 'toggle-mic',
  'com.crazybatto.capture.scene-next': 'next-scene'
};

let socket;

function argument(name) {
  const index = process.argv.indexOf(name);
  return index >= 0 ? process.argv[index + 1] : '';
}

function connectElgatoStreamDeckSocket(port, pluginUUID, registerEvent) {
  if (!port || !pluginUUID || !registerEvent) {
    throw new Error('Stream Deck hat die Verbindungsparameter nicht mitgegeben.');
  }
  socket = new WebSocket('ws://127.0.0.1:' + port);
  socket.addEventListener('open', () => {
    socket.send(JSON.stringify({ event: registerEvent, uuid: pluginUUID }));
  });
  socket.addEventListener('message', async (message) => {
    let event;
    try { event = JSON.parse(message.data); } catch { return; }
    if (event.event !== 'keyDown') return;
    const action = ACTIONS[event.action];
    if (!action) return;
    try {
      const response = await fetch('http://127.0.0.1:35631/api/streamdeck', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ action })
      });
      const result = await response.json();
      if (!response.ok) throw new Error(result.error || 'Aktion fehlgeschlagen');
      if (socket && socket.readyState === WebSocket.OPEN) {
        socket.send(JSON.stringify({
          event: 'setTitle',
          context: event.context,
          payload: {
            title: action === 'start-recording' ? 'REC' : action.toUpperCase().replaceAll('-', '\n'),
            target: 'HARDWARE'
          }
        }));
      }
    } catch (error) {
      if (socket && socket.readyState === WebSocket.OPEN) {
        socket.send(JSON.stringify({
          event: 'showAlert',
          context: event.context
        }));
      }
    }
  });
}

connectElgatoStreamDeckSocket(argument('-port'), argument('-pluginUUID'), argument('-registerEvent'));

import React, { useEffect, useState } from 'react';
import {
  ActivityIndicator,
  Image,
  SafeAreaView,
  ScrollView,
  StatusBar,
  StyleSheet,
  Text,
  TextInput,
  Pressable,
  View
} from 'react-native';

const PORT = 35631;

export default function App() {
  const [host, setHost] = useState('');
  const [code, setCode] = useState('');
  const [token, setToken] = useState('');
  const [title, setTitle] = useState('Handy-Aufnahme');
  const [state, setState] = useState(null);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState('');

  function baseUrl() {
    const cleaned = host.trim().replace(/^https?:\/\//i, '').replace(/\/$/, '');
    if (!cleaned) throw new Error('Trage zuerst die WLAN-Adresse deines PCs ein.');
    return 'http://' + (cleaned.includes(':') ? cleaned : cleaned + ':' + PORT);
  }

  async function pair() {
    setBusy(true);
    setMessage('');
    try {
      const response = await fetch(baseUrl() + '/api/pair', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ code: code.trim() })
      });
      const result = await response.json();
      if (!response.ok) throw new Error(result.error || 'Kopplung fehlgeschlagen.');
      setToken(result.token);
      setMessage('Verbunden. Dein Sitzungsschlüssel bleibt nur in dieser App-Sitzung.');
    } catch (error) {
      setMessage(error.message || 'PC nicht erreichbar. Prüfe WLAN-Adresse und Code.');
    } finally {
      setBusy(false);
    }
  }

  async function refresh() {
    if (!token) return;
    try {
      const response = await fetch(baseUrl() + '/api/state', {
        headers: { Authorization: 'Bearer ' + token }
      });
      const result = await response.json();
      if (!response.ok) throw new Error(result.error || 'Verbindung getrennt.');
      setState(result);
    } catch (error) {
      setMessage(error.message || 'Verbindung zum PC verloren.');
      setToken('');
      setState(null);
    }
  }

  async function command(action, payload = {}) {
    if (!token) return;
    setBusy(true);
    setMessage('');
    try {
      const response = await fetch(baseUrl() + '/api/command', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: 'Bearer ' + token },
        body: JSON.stringify({ action, payload })
      });
      const result = await response.json();
      if (!response.ok) throw new Error(result.error || 'Aktion fehlgeschlagen.');
      await refresh();
    } catch (error) {
      setMessage(error.message || 'Aktion fehlgeschlagen.');
    } finally {
      setBusy(false);
    }
  }

  useEffect(() => {
    if (!token) return undefined;
    refresh();
    const timer = setInterval(refresh, 2200);
    return () => clearInterval(timer);
  }, [token]);

  const recording = Boolean(state && state.recording);
  const paused = Boolean(state && state.paused);
  const streaming = Boolean(state && state.streaming);

  return (
    <SafeAreaView style={styles.safe}>
      <StatusBar barStyle="light-content" backgroundColor="#090b0f" />
      <ScrollView contentContainerStyle={styles.container}>
        <View style={styles.header}>
          <View style={styles.brandIcon}><Image source={require('./assets/brand-logo.png')} style={styles.brandImage} /></View>
          <View><Text style={styles.brand}>CRAZY_BATTO</Text><Text style={styles.brandSub}>CAPTURE STUDIO</Text></View>
          <View style={[styles.dot, token ? styles.online : null]} />
        </View>

        {!token ? (
          <View style={styles.card}>
            <Text style={styles.kicker}>LOKALE KOPPLUNG</Text>
            <Text style={styles.heading}>Mit deinem PC verbinden</Text>
            <Text style={styles.copy}>PC und Handy müssen im selben WLAN sein. Die Adresse und den 6-stelligen Code findest du in der PC-App unter Handy-Steuerung.</Text>
            <Text style={styles.label}>PC-Adresse, zum Beispiel 192.168.1.10</Text>
            <TextInput autoCapitalize="none" autoCorrect={false} keyboardType="url" style={styles.input} placeholder="192.168.1.10:35631" placeholderTextColor="#737b85" value={host} onChangeText={setHost} />
            <Text style={styles.label}>Verbindungscode</Text>
            <TextInput keyboardType="number-pad" maxLength={6} style={[styles.input, styles.codeInput]} placeholder="000000" placeholderTextColor="#737b85" value={code} onChangeText={setCode} />
            <Pressable style={styles.goldButton} onPress={pair} disabled={busy}>
              {busy ? <ActivityIndicator color="#17130a" /> : <Text style={styles.goldText}>PC koppeln</Text>}
            </Pressable>
            <Text style={styles.message}>{message || 'Dein Zugang wird automatisch ungültig, wenn du den Handy-Link am PC ausschaltest.'}</Text>
          </View>
        ) : (
          <>
            <View style={styles.statusCard}>
              <Text style={styles.kicker}>STUDIO-STATUS</Text>
              <Text style={styles.heading}>{recording ? (paused ? 'Aufnahme pausiert' : 'Aufnahme läuft') : 'Bereit für deine Aufnahme'}</Text>
              <Text style={styles.copy}>{state && state.currentScene ? 'Szene: ' + state.currentScene : 'OBS ist verbunden'}</Text>
              <View style={styles.badges}>
                <Text style={[styles.badge, recording ? styles.badgeLive : null]}>{recording ? '● AUFNAHME' : 'AUFNAHME AUS'}</Text>
                <Text style={[styles.badge, streaming ? styles.badgeLive : null]}>{streaming ? '● LIVE' : 'LIVE AUS'}</Text>
              </View>
            </View>

            <View style={styles.card}>
              <Text style={styles.kicker}>AUFNAHMETITEL</Text>
              <TextInput style={styles.input} value={title} onChangeText={setTitle} maxLength={64} placeholder="Titel" placeholderTextColor="#737b85" />
              <Pressable style={[styles.recordButton, recording ? styles.disabled : null]} disabled={busy || recording} onPress={() => command('start-recording', { title, mode: 'landscape' })}>
                <Text style={styles.recordText}>●  Aufnahme starten</Text>
              </Pressable>
              <View style={styles.row}>
                <Pressable style={[styles.controlButton, (!recording || busy) ? styles.disabled : null]} disabled={!recording || busy} onPress={() => command(paused ? 'resume-recording' : 'pause-recording')}>
                  <Text style={styles.controlText}>{paused ? '▶ Fortsetzen' : 'Ⅱ Pause'}</Text>
                </Pressable>
                <Pressable style={[styles.controlButton, styles.stopButton, (!recording || busy) ? styles.disabled : null]} disabled={!recording || busy} onPress={() => command('stop-recording')}>
                  <Text style={styles.controlText}>■ Stop</Text>
                </Pressable>
              </View>
            </View>

            <View style={styles.card}>
              <Text style={styles.kicker}>SZENE UND LIVE</Text>
              <Text style={styles.label}>Programmszene</Text>
              <View style={styles.sceneList}>
                {(state && state.scenes || []).map((scene) => {
                  const name = scene.sceneName || scene;
                  return <Pressable key={name} style={[styles.sceneChip, state.currentScene === name ? styles.sceneActive : null]} onPress={() => command('set-scene', { sceneName: name })}><Text style={styles.sceneText}>{name}</Text></Pressable>;
                })}
              </View>
              <View style={styles.row}>
                <Pressable style={[styles.controlButton, streaming ? styles.disabled : null]} disabled={streaming || busy} onPress={() => command('start-stream')}><Text style={styles.controlText}>◉ Live starten</Text></Pressable>
                <Pressable style={[styles.controlButton, styles.stopButton, !streaming ? styles.disabled : null]} disabled={!streaming || busy} onPress={() => command('stop-stream')}><Text style={styles.controlText}>Live beenden</Text></Pressable>
              </View>
              <Pressable style={styles.disconnect} onPress={() => { setToken(''); setState(null); setMessage('Handy-Verbindung getrennt.'); }}><Text style={styles.disconnectText}>Handy-Verbindung trennen</Text></Pressable>
            </View>
          </>
        )}
        {busy && token ? <ActivityIndicator style={styles.spinner} color="#d7ad59" /> : null}
        {!!message && token ? <Text style={styles.message}>{message}</Text> : null}
        <Text style={styles.footer}>LOKALE VERBINDUNG · CRAZY_BATTO CAPTURE STUDIO 0.1</Text>
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: '#090b0f' },
  container: { padding: 18, paddingBottom: 34, maxWidth: 620, width: '100%', alignSelf: 'center' },
  header: { flexDirection: 'row', alignItems: 'center', marginBottom: 22 },
  brandIcon: { width: 43, height: 43, borderRadius: 13, borderWidth: 1, borderColor: '#7d6332', backgroundColor: '#16130d', alignItems: 'center', justifyContent: 'center', marginRight: 11 },
  brandImage: { width: 43, height: 43, borderRadius: 13 },
  brand: { color: '#f4f1e9', fontSize: 11, letterSpacing: 1.8, fontWeight: '800' },
  brandSub: { color: '#c7a355', fontSize: 8, letterSpacing: 2, marginTop: 4, fontWeight: '700' },
  dot: { width: 8, height: 8, borderRadius: 9, backgroundColor: '#6f7781', marginLeft: 'auto' },
  online: { backgroundColor: '#63d59a' },
  card: { padding: 17, borderRadius: 14, borderWidth: 1, borderColor: '#282723', backgroundColor: '#12151a', marginBottom: 13 },
  statusCard: { padding: 17, borderRadius: 14, borderWidth: 1, borderColor: '#664f28', backgroundColor: '#191711', marginBottom: 13 },
  kicker: { color: '#b79650', fontSize: 9, letterSpacing: 1.5, fontWeight: '800' },
  heading: { color: '#f5f0e5', fontSize: 19, fontWeight: '700', marginTop: 8 },
  copy: { color: '#969da6', fontSize: 11, lineHeight: 17, marginTop: 7 },
  label: { color: '#aeb4bb', fontSize: 10, marginTop: 15, marginBottom: 7 },
  input: { height: 44, paddingHorizontal: 12, borderRadius: 8, borderWidth: 1, borderColor: '#343840', color: '#f2efe8', backgroundColor: '#0c0f13', fontSize: 12 },
  codeInput: { fontSize: 21, letterSpacing: 8, textAlign: 'center' },
  goldButton: { height: 45, borderRadius: 8, alignItems: 'center', justifyContent: 'center', backgroundColor: '#d8b15f', marginTop: 16 },
  goldText: { color: '#161208', fontWeight: '800', fontSize: 12 },
  message: { color: '#8e969f', fontSize: 9, lineHeight: 15, marginTop: 11 },
  badges: { flexDirection: 'row', gap: 7, marginTop: 15 },
  badge: { overflow: 'hidden', borderRadius: 20, borderWidth: 1, borderColor: '#343840', paddingHorizontal: 9, paddingVertical: 6, color: '#a2a8b0', fontSize: 8, letterSpacing: .6 },
  badgeLive: { color: '#ffb8bd', borderColor: '#7d353a', backgroundColor: '#3a171b' },
  recordButton: { height: 50, borderRadius: 9, alignItems: 'center', justifyContent: 'center', backgroundColor: '#7a2229', borderWidth: 1, borderColor: '#a5474d', marginTop: 15 },
  recordText: { color: '#fff0f0', fontWeight: '800', fontSize: 12 },
  row: { flexDirection: 'row', gap: 8, marginTop: 10 },
  controlButton: { flex: 1, minHeight: 43, alignItems: 'center', justifyContent: 'center', backgroundColor: '#20242a', borderWidth: 1, borderColor: '#393e46', borderRadius: 8 },
  stopButton: { borderColor: '#623438', backgroundColor: '#281719' },
  controlText: { color: '#e1d7c3', fontSize: 10, fontWeight: '700' },
  disabled: { opacity: .42 },
  sceneList: { flexDirection: 'row', flexWrap: 'wrap', gap: 7, marginTop: 4 },
  sceneChip: { paddingHorizontal: 10, paddingVertical: 8, borderWidth: 1, borderColor: '#343840', borderRadius: 8, backgroundColor: '#0d1015' },
  sceneActive: { borderColor: '#a78340', backgroundColor: '#2a2416' },
  sceneText: { color: '#ded8cb', fontSize: 10 },
  disconnect: { alignItems: 'center', marginTop: 14, padding: 9 },
  disconnectText: { color: '#f29399', fontSize: 9 },
  spinner: { margin: 8 },
  footer: { color: '#59616b', fontSize: 7, letterSpacing: 1, textAlign: 'center', marginTop: 17 }
});

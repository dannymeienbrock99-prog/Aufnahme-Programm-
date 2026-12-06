package de.crazybatto.capturemobile;

import android.app.Activity;
import android.graphics.Color;
import android.graphics.Typeface;
import android.graphics.drawable.GradientDrawable;
import android.os.Bundle;
import android.os.Handler;
import android.os.Looper;
import android.view.Gravity;
import android.view.View;
import android.view.inputmethod.InputMethodManager;
import android.content.Context;
import android.content.Intent;
import android.net.Uri;
import android.widget.Button;
import android.widget.EditText;
import android.widget.LinearLayout;
import android.widget.ScrollView;
import android.widget.TextView;
import android.widget.Toast;

import org.json.JSONArray;
import org.json.JSONObject;

import java.io.BufferedReader;
import java.io.InputStream;
import java.io.InputStreamReader;
import java.io.OutputStream;
import java.net.HttpURLConnection;
import java.net.URL;
import java.nio.charset.StandardCharsets;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;

public final class MainActivity extends Activity {
    private static final int BG = Color.rgb(9, 11, 15);
    private static final int PANEL = Color.rgb(18, 21, 26);
    private static final int GOLD = Color.rgb(216, 177, 95);
    private static final int TEXT = Color.rgb(245, 240, 229);
    private static final int MUTED = Color.rgb(150, 157, 166);
    private static final int PORT = 35631;

    private final Handler handler = new Handler(Looper.getMainLooper());
    private final ExecutorService worker = Executors.newSingleThreadExecutor();
    private String host = "";
    private String token = "";
    private String title = "Handy-Aufnahme";
    private boolean busy = false;
    private JSONObject currentState;
    private LinearLayout root;
    private EditText hostInput;
    private EditText codeInput;
    private EditText titleInput;
    private TextView messageView;
    private TextView statusView;
    private TextView sceneNameView;
    private TextView badgesView;
    private LinearLayout scenesView;

    private final Runnable poll = new Runnable() {
        @Override public void run() {
            if (token.isEmpty()) return;
            refreshState(false);
            handler.postDelayed(this, 2200);
        }
    };

    @Override
    protected void onCreate(Bundle savedInstanceState) {
        super.onCreate(savedInstanceState);
        getWindow().setStatusBarColor(BG);
        getWindow().setNavigationBarColor(BG);
        getWindow().getDecorView().setSystemUiVisibility(0);
        showPairScreen("");
    }

    @Override
    protected void onDestroy() {
        handler.removeCallbacksAndMessages(null);
        worker.shutdownNow();
        super.onDestroy();
    }

    private void showPairScreen(String message) {
        root = page();
        header(root, false);
        LinearLayout card = card(root, false);
        text(card, "LOKALE KOPPLUNG", 10, GOLD, true, 0, 3);
        text(card, "Mit deinem PC verbinden", 22, TEXT, true, 0, 7);
        text(card, "PC und Handy müssen im selben WLAN sein. Adresse und 6-stelligen Code findest du in der PC-App unter „Handy-Steuerung“.", 13, MUTED, false, 0, 8);
        label(card, "PC-Adresse");
        hostInput = input(card, "z. B. 192.168.1.10");
        hostInput.setText(host);
        label(card, "Verbindungscode");
        codeInput = input(card, "6-stelliger Code");
        codeInput.setInputType(2);
        codeInput.setLetterSpacing(0.35f);
        Button pair = button("PC koppeln", GOLD, Color.rgb(24, 19, 9));
        card.addView(pair, matchWrap(49, 16, 0, 0, 0));
        pair.setOnClickListener(v -> pair());
        messageView = text(card, message.isEmpty() ? "Der Code wird nach 5 Minuten ungültig. Der Zugriff endet, wenn du den Handy-Link am PC ausschaltest." : message, 12, message.isEmpty() ? MUTED : Color.rgb(255, 160, 165), false, 0, 8);
        root.addView(new View(this), new LinearLayout.LayoutParams(1, dp(18)));
        text(root, "CRAZY_BATTO CAPTURE STUDIO  •  LOKALE VERBINDUNG", 10, MUTED, true, 0, 0);
    }

    private void showControlScreen() {
        root = page();
        header(root, true);

        LinearLayout status = card(root, true);
        text(status, "STUDIO-STATUS", 10, GOLD, true, 0, 4);
        statusView = text(status, "Bereit für deine Aufnahme", 21, TEXT, true, 0, 5);
        sceneNameView = text(status, "OBS ist verbunden", 13, MUTED, false, 0, 8);
        badgesView = text(status, "AUFNAHME AUS      •      LIVE AUS", 11, MUTED, true, 0, 0);

        LinearLayout record = card(root, true);
        text(record, "AUFNAHMETITEL", 10, GOLD, true, 0, 6);
        titleInput = input(record, "Titel für die Aufnahme");
        titleInput.setText(title);
        Button start = button("●  Aufnahme starten", Color.rgb(122, 34, 41), Color.WHITE);
        record.addView(start, matchWrap(50, 14, 0, 0, 0));
        start.setOnClickListener(v -> {
            title = titleInput.getText().toString().trim();
            if (title.isEmpty()) title = "Neue Aufnahme";
            try {
                JSONObject payload = new JSONObject().put("title", title).put("mode", "landscape");
                command("start-recording", payload);
            } catch (Exception e) { showMessage(e.getMessage()); }
        });
        LinearLayout row = row(record);
        Button pause = button("Ⅱ  Pause", Color.rgb(32, 36, 42), TEXT);
        Button stop = button("■  Stop", Color.rgb(40, 23, 25), Color.rgb(255, 205, 207));
        row.addView(pause, weightWrap(44, 0, 7));
        row.addView(stop, weightWrap(44, 7, 0));
        pause.setOnClickListener(v -> command(bool(currentState, "paused") ? "resume-recording" : "pause-recording", empty()));
        stop.setOnClickListener(v -> command("stop-recording", empty()));

        LinearLayout scenes = card(root, true);
        text(scenes, "SZENE UND LIVE", 10, GOLD, true, 0, 5);
        text(scenes, "Programmszene", 13, MUTED, false, 0, 6);
        scenesView = new LinearLayout(this);
        scenesView.setOrientation(LinearLayout.VERTICAL);
        scenes.addView(scenesView, matchWrap(-2, 0, 0, 0, 0));
        LinearLayout liveRow = row(scenes);
        Button live = button("▶  Live starten", Color.rgb(32, 36, 42), TEXT);
        Button endLive = button("Live beenden", Color.rgb(40, 23, 25), Color.rgb(255, 205, 207));
        liveRow.addView(live, weightWrap(44, 0, 7));
        liveRow.addView(endLive, weightWrap(44, 7, 0));
        live.setOnClickListener(v -> command("start-stream", empty()));
        endLive.setOnClickListener(v -> command("stop-stream", empty()));

        Button disconnect = button("Handy-Verbindung trennen", Color.TRANSPARENT, Color.rgb(242, 147, 153));
        scenes.addView(disconnect, matchWrap(42, 8, 0, 0, 0));
        disconnect.setOnClickListener(v -> disconnect());

        text(root, "VERBUNDEN ÜBER DEIN LOKALES WLAN", 10, MUTED, true, 0, 12);
        renderState(currentState);
    }

    private void pair() {
        String enteredHost = hostInput.getText().toString().trim();
        String code = codeInput.getText().toString().trim();
        if (enteredHost.isEmpty()) { setMessage("Trage zuerst die WLAN-Adresse deines PCs ein."); return; }
        if (code.length() != 6) { setMessage("Der Verbindungscode muss 6 Ziffern haben."); return; }
        host = normalizeHost(enteredHost);
        setBusy(true);
        worker.execute(() -> {
            try {
                JSONObject response = request("POST", "/api/pair", new JSONObject().put("code", code), "");
                String received = response.optString("token", "");
                if (received.isEmpty()) throw new Exception("Der PC hat keinen Sitzungsschlüssel zurückgegeben.");
                runOnUiThread(() -> {
                    token = received;
                    currentState = new JSONObject();
                    busy = false;
                    showControlScreen();
                    handler.removeCallbacks(poll);
                    handler.post(poll);
                });
            } catch (Exception e) {
                runOnUiThread(() -> { setBusy(false); setMessage(e.getMessage()); });
            }
        });
    }

    private void refreshState(boolean showErrors) {
        if (token.isEmpty() || busy) return;
        worker.execute(() -> {
            try {
                JSONObject result = request("GET", "/api/state", null, token);
                runOnUiThread(() -> { currentState = result; renderState(result); });
            } catch (Exception e) {
                if (showErrors) runOnUiThread(() -> showMessage(e.getMessage()));
            }
        });
    }

    private void command(String action, JSONObject payload) {
        if (token.isEmpty() || busy) return;
        setBusy(true);
        worker.execute(() -> {
            try {
                request("POST", "/api/command", new JSONObject().put("action", action).put("payload", payload), token);
                JSONObject result = request("GET", "/api/state", null, token);
                runOnUiThread(() -> {
                    setBusy(false);
                    currentState = result;
                    renderState(result);
                });
            } catch (Exception e) {
                runOnUiThread(() -> { setBusy(false); showMessage(e.getMessage()); });
            }
        });
    }

    private JSONObject request(String method, String path, JSONObject body, String bearer) throws Exception {
        HttpURLConnection connection = null;
        try {
            URL url = new URL(baseUrl() + path);
            connection = (HttpURLConnection) url.openConnection();
            connection.setRequestMethod(method);
            connection.setConnectTimeout(5000);
            connection.setReadTimeout(7000);
            connection.setRequestProperty("Accept", "application/json");
            if (bearer != null && !bearer.isEmpty()) connection.setRequestProperty("Authorization", "Bearer " + bearer);
            if (body != null) {
                connection.setDoOutput(true);
                connection.setRequestProperty("Content-Type", "application/json; charset=utf-8");
                byte[] bytes = body.toString().getBytes(StandardCharsets.UTF_8);
                connection.setFixedLengthStreamingMode(bytes.length);
                try (OutputStream output = connection.getOutputStream()) { output.write(bytes); }
            }
            int status = connection.getResponseCode();
            InputStream stream = status >= 400 ? connection.getErrorStream() : connection.getInputStream();
            StringBuilder response = new StringBuilder();
            if (stream != null) {
                try (BufferedReader reader = new BufferedReader(new InputStreamReader(stream, StandardCharsets.UTF_8))) {
                    String line;
                    while ((line = reader.readLine()) != null) response.append(line);
                }
            }
            JSONObject result = response.length() == 0 ? new JSONObject() : new JSONObject(response.toString());
            if (status < 200 || status >= 300) throw new Exception(result.optString("error", "HTTP " + status));
            return result;
        } finally {
            if (connection != null) connection.disconnect();
        }
    }

    private void renderState(JSONObject state) {
        if (state == null || root == null || statusView == null) return;
        boolean recording = state.optBoolean("recording");
        boolean paused = state.optBoolean("paused");
        boolean streaming = state.optBoolean("streaming");
        statusView.setText(recording ? (paused ? "Aufnahme pausiert" : "Aufnahme läuft") : "Bereit für deine Aufnahme");
        String scene = state.optString("currentScene", "");
        sceneNameView.setText(scene.isEmpty() ? "OBS ist verbunden" : "Szene: " + scene);
        if (badgesView != null) {
            badgesView.setText((recording ? (paused ? "Ⅱ PAUSIERT" : "● AUFNAHME") : "AUFNAHME AUS") +
                    "      •      " + (streaming ? "● LIVE" : "LIVE AUS"));
            badgesView.setTextColor(recording || streaming ? Color.rgb(255, 174, 178) : MUTED);
        }
        if (scenesView != null) {
            scenesView.removeAllViews();
            JSONArray scenes = state.optJSONArray("scenes");
            if (scenes == null || scenes.length() == 0) {
                text(scenesView, "Keine Szene geladen", 12, MUTED, false, 0, 5);
            } else {
                for (int i = 0; i < scenes.length(); i++) {
                    Object item = scenes.opt(i);
                    String name = item instanceof JSONObject ? ((JSONObject) item).optString("sceneName", "") : String.valueOf(item);
                    if (name.isEmpty()) continue;
                    Button sceneButton = button(name, name.equals(scene) ? Color.rgb(48, 39, 22) : Color.rgb(13, 16, 21), TEXT);
                    scenesView.addView(sceneButton, matchWrap(42, 3, 0, 3, 0));
                    sceneButton.setOnClickListener(v -> command("set-scene", new JSONObjectSafe().with("sceneName", name)));
                }
            }
        }
    }

    private void disconnect() {
        token = "";
        currentState = null;
        handler.removeCallbacks(poll);
        showPairScreen("Handy-Verbindung getrennt.");
    }

    private void setBusy(boolean value) {
        busy = value;
        if (messageView != null && value) messageView.setText("Verbindung wird verarbeitet …");
    }

    private void setMessage(String value) {
        if (messageView != null) messageView.setText(value == null || value.isEmpty() ? "Verbindung fehlgeschlagen." : value);
    }

    private void showMessage(String value) {
        Toast.makeText(this, value == null || value.isEmpty() ? "Aktion fehlgeschlagen." : value, Toast.LENGTH_LONG).show();
    }

    private String baseUrl() {
        return "http://" + host + (host.contains(":") ? "" : ":" + PORT);
    }

    private String normalizeHost(String value) {
        String cleaned = value.trim().replaceFirst("(?i)^https?://", "");
        while (cleaned.endsWith("/")) cleaned = cleaned.substring(0, cleaned.length() - 1);
        if (cleaned.contains(":")) return cleaned;
        return cleaned + ":" + PORT;
    }

    private LinearLayout page() {
        ScrollView scroll = new ScrollView(this);
        scroll.setFillViewport(true);
        scroll.setBackgroundColor(BG);
        root = new LinearLayout(this);
        root.setOrientation(LinearLayout.VERTICAL);
        root.setPadding(dp(18), dp(16), dp(18), dp(26));
        scroll.addView(root, new ScrollView.LayoutParams(-1, -2));
        setContentView(scroll);
        return root;
    }

    private void header(LinearLayout parent, boolean online) {
        LinearLayout row = new LinearLayout(this);
        row.setGravity(Gravity.CENTER_VERTICAL);
        row.setPadding(0, 0, 0, dp(18));
        TextView mark = new TextView(this);
        mark.setText("龍");
        mark.setTextSize(26);
        mark.setTextColor(GOLD);
        mark.setTypeface(Typeface.DEFAULT, Typeface.BOLD);
        mark.setGravity(Gravity.CENTER);
        mark.setBackground(round(Color.rgb(26, 22, 14), GOLD, 13));
        row.addView(mark, new LinearLayout.LayoutParams(dp(46), dp(46)));
        LinearLayout names = new LinearLayout(this);
        names.setOrientation(LinearLayout.VERTICAL);
        names.setPadding(dp(11), 0, 0, 0);
        text(names, "CRAZY_BATTO", 12, TEXT, true, 0, 2);
        text(names, "CAPTURE STUDIO", 9, GOLD, true, 0, 0);
        row.addView(names, new LinearLayout.LayoutParams(0, -2, 1));
        TextView dot = text(row, online ? "●" : "○", 15, online ? Color.rgb(99, 213, 154) : MUTED, true, 0, 0);
        dot.setGravity(Gravity.CENTER);
        parent.addView(row, matchWrap(-2, 0, 0, 0, 0));
    }

    private LinearLayout card(LinearLayout parent, boolean status) {
        LinearLayout box = new LinearLayout(this);
        box.setOrientation(LinearLayout.VERTICAL);
        box.setPadding(dp(17), dp(17), dp(17), dp(17));
        box.setBackground(round(status ? Color.rgb(25, 23, 17) : PANEL, status ? Color.rgb(102, 79, 40) : Color.rgb(40, 39, 35), 14));
        LinearLayout.LayoutParams params = matchWrap(-2, 0, 0, 0, 13);
        parent.addView(box, params);
        return box;
    }

    private TextView text(LinearLayout parent, String value, int size, int color, boolean bold, int top, int bottom) {
        TextView view = new TextView(this);
        view.setText(value);
        view.setTextSize(size);
        view.setTextColor(color);
        if (bold) view.setTypeface(Typeface.DEFAULT, Typeface.BOLD);
        view.setGravity(Gravity.CENTER_VERTICAL);
        LinearLayout.LayoutParams params = matchWrap(-2, 0, 0, top, bottom);
        parent.addView(view, params);
        return view;
    }

    private void label(LinearLayout parent, String value) {
        text(parent, value, 12, MUTED, false, 13, 6);
    }

    private EditText input(LinearLayout parent, String hint) {
        EditText field = new EditText(this);
        field.setSingleLine(true);
        field.setTextSize(14);
        field.setTextColor(TEXT);
        field.setHintTextColor(Color.rgb(115, 123, 133));
        field.setHint(hint);
        field.setPadding(dp(12), 0, dp(12), 0);
        field.setBackground(round(Color.rgb(12, 15, 19), Color.rgb(52, 56, 64), 8));
        parent.addView(field, matchWrap(46, 0, 0, 0, 0));
        return field;
    }

    private LinearLayout row(LinearLayout parent) {
        LinearLayout row = new LinearLayout(this);
        row.setOrientation(LinearLayout.HORIZONTAL);
        row.setPadding(0, dp(10), 0, 0);
        parent.addView(row, matchWrap(-2, 0, 0, 0, 0));
        return row;
    }

    private Button button(String value, int fill, int color) {
        Button button = new Button(this);
        button.setText(value);
        button.setTextSize(12);
        button.setTextColor(color);
        button.setAllCaps(false);
        button.setTypeface(Typeface.DEFAULT, Typeface.BOLD);
        button.setBackground(round(fill, fill == Color.TRANSPARENT ? Color.rgb(40, 39, 35) : fill, 9));
        return button;
    }

    private GradientDrawable round(int fill, int stroke, int radius) {
        GradientDrawable shape = new GradientDrawable();
        shape.setColor(fill);
        shape.setCornerRadius(dp(radius));
        shape.setStroke(dp(1), stroke);
        return shape;
    }

    private LinearLayout.LayoutParams matchWrap(int height, int left, int top, int right, int bottom) {
        LinearLayout.LayoutParams p = new LinearLayout.LayoutParams(-1, height < 0 ? height : dp(height));
        p.setMargins(dp(left), dp(top), dp(right), dp(bottom));
        return p;
    }

    private LinearLayout.LayoutParams weightWrap(int height, int left, int right) {
        LinearLayout.LayoutParams p = new LinearLayout.LayoutParams(0, dp(height), 1);
        p.setMargins(dp(left), 0, dp(right), 0);
        return p;
    }

    private LinearLayout.LayoutParams matchWrap(int height, int top, int bottom) {
        return matchWrap(height, 0, top, 0, bottom);
    }

    private int dp(int value) {
        return Math.round(value * getResources().getDisplayMetrics().density);
    }

    private boolean bool(JSONObject object, String key) {
        return object != null && object.optBoolean(key);
    }

    private JSONObject empty() {
        return new JSONObject();
    }

    private static final class JSONObjectSafe {
        JSONObject value = new JSONObject();
        JSONObject with(String key, String data) {
            try { value.put(key, data); } catch (Exception ignored) {}
            return value;
        }
    }
}

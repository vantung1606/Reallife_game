package com.vantung1606.novacity;

import android.app.Activity;
import android.app.ActivityManager;
import android.app.AlertDialog;
import android.content.ActivityNotFoundException;
import android.content.ContentValues;
import android.content.Intent;
import android.content.SharedPreferences;
import android.content.pm.ActivityInfo;
import android.content.pm.PackageInfo;
import android.net.Uri;
import android.os.Build;
import android.os.Bundle;
import android.os.SystemClock;
import android.provider.MediaStore;
import android.text.InputType;
import android.util.Base64;
import android.view.Gravity;
import android.view.View;
import android.view.ViewGroup;
import android.view.WindowInsets;
import android.view.WindowInsetsController;
import android.view.WindowManager;
import android.webkit.RenderProcessGoneDetail;
import android.webkit.WebResourceError;
import android.webkit.WebResourceRequest;
import android.webkit.WebResourceResponse;
import android.webkit.WebSettings;
import android.webkit.WebView;
import android.webkit.WebViewClient;
import android.widget.Button;
import android.widget.EditText;
import android.widget.FrameLayout;
import android.widget.ImageView;
import android.widget.LinearLayout;
import android.widget.ProgressBar;
import android.widget.TextView;
import android.widget.Toast;
import androidx.webkit.WebViewCompat;
import androidx.webkit.WebViewFeature;
import java.io.IOException;
import java.io.InputStream;
import java.io.OutputStream;
import java.util.Collections;
import java.util.HashMap;
import java.util.Map;
import java.util.Set;
import org.json.JSONObject;

/**
 * The game as an app. Its files lie on the phone (Store), the drawing is done by the phone's own web engine, and only the world itself comes from the server.
 * The app lends the page what it does not have by itself: turning the phone, saving pictures, the back key and a picture that suits the phone.
 */
public class MainActivity extends Activity {
    /** The page uses :has(), dvh units and WebGL 2; older engines draw it wrongly. */
    private static final int OLDEST_ENGINE = 108, SAVE = 7;

    /** Runs before the page's own scripts. */
    private static final String LENT = """
        (() => {
          if (window.top !== window || !window.NovaApp) return;
          const say = m => NovaApp.postMessage(JSON.stringify(m));
          try { Object.defineProperty(navigator, 'standalone', { value: true }); } catch {}
          const o = screen.orientation;
          if (o) { o.lock = to => { say({ turn: String(to) }); return Promise.resolve(); }; o.unlock = () => say({ turn: 'any' }); }
// The rules of the page forbid reading a blob address, so the blobs are remembered where the addresses are made.
          const blobs = new Map(), make = URL.createObjectURL, drop = URL.revokeObjectURL;
          URL.createObjectURL = b => { const u = make.call(URL, b); if (b instanceof Blob && b.type.startsWith('image/')) blobs.set(u, b); return u; };
          URL.revokeObjectURL = u => { blobs.delete(u); drop.call(URL, u); };
          const keep = a => { const name = a.download || 'nova-city.png', b = blobs.get(a.href); if (!b) { say({ save: a.href.startsWith('data:') ? a.href : '', name }); return; } const f = new FileReader(); f.onload = () => say({ save: f.result, name }); f.readAsDataURL(b); };
          const own = a => a && a.hasAttribute('download') && /^(blob|data):/.test(a.href);
          document.addEventListener('click', e => { const a = e.target.closest?.('a'); if (own(a)) { e.preventDefault(); keep(a); } }, true);
          const click = HTMLAnchorElement.prototype.click;
          HTMLAnchorElement.prototype.click = function () { if (own(this) && !this.isConnected) keep(this); else click.call(this); };
        })();""";

    /** How much is drawn (WebClient/src/game/graphics.ts), as chosen at the first start. Later choices in the game's own settings are left alone. */
    private static final String[] PICTURES = {
        "{scale:.8,shadows:0,textures:0,view:.5,reach:90,trees:.5,street:.5,people:.5,cars:.5,grass:0,rain:0,smooth:false,corners:false,steady:true}",
        "{scale:1,shadows:1,textures:0,view:.5,reach:130,trees:.5,street:.5,people:.5,cars:.5,grass:.5,rain:.5,smooth:true,corners:false,steady:true}",
        "{scale:1.25,shadows:2,textures:1,view:1,reach:260,trees:1,street:1,people:1,cars:1,grass:1,rain:1,smooth:true,corners:false,steady:true}" };
    private static final String PICTURE = "(() => { try { if (localStorage.getItem('nova.picture') !== '%1$s') { localStorage.setItem('nova.picture', '%1$s'); localStorage.setItem('realm.graphics', JSON.stringify(%2$s)); localStorage.setItem('realm.pace', '%3$d'); localStorage.removeItem('realm.relief'); } } catch {} })();";

    /** What the back key does inside the page: closes the uppermost window, as Escape does on a computer. */
    private static final String ESCAPE = """
        (() => {
          const d = [...document.querySelectorAll('dialog[open]')].pop();
          if (d) { if (d.requestClose) d.requestClose(); else if (d.dispatchEvent(new Event('cancel', { cancelable: true }))) d.close(); return; }
          const at = document.activeElement || document.body;
          for (const kind of ['keydown', 'keyup']) at.dispatchEvent(new KeyboardEvent(kind, { key: 'Escape', code: 'Escape', bubbles: true, cancelable: true }));
        })();""";

    private FrameLayout root;
    private WebView web;
    private LinearLayout card;
    private SharedPreferences kept;
    private String server = "";
    private boolean failed;
    private long backAt = -10_000;
    private byte[] waiting;
    private Store store;
    private int turn;

    @Override protected void onCreate(Bundle state) {
        super.onCreate(state);
        kept = getSharedPreferences("nova", MODE_PRIVATE);
        getWindow().addFlags(WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON);
        WindowManager.LayoutParams a = getWindow().getAttributes();
        if (Build.VERSION.SDK_INT >= 28) a.layoutInDisplayCutoutMode = WindowManager.LayoutParams.LAYOUT_IN_DISPLAY_CUTOUT_MODE_SHORT_EDGES;
        getWindow().setAttributes(a);
        root = new FrameLayout(this);
        root.setBackgroundResource(R.color.night);
        setContentView(root);
        // Where the window lies under the bars, the system no longer makes room for the keyboard by itself.
        root.setOnApplyWindowInsetsListener((v, in) -> {
            if (Build.VERSION.SDK_INT >= 30) v.setPadding(0, 0, 0, in.isVisible(WindowInsets.Type.ime()) ? in.getInsets(WindowInsets.Type.ime()).bottom : 0);
            return in;
        });
        wide();
        server = BuildConfig.SERVER.isEmpty() ? kept.getString("server", "") : clean(BuildConfig.SERVER);
        if (server == null || server.isEmpty()) askAddress(); else begin();
        checkEngine();
    }

    /** The whole screen, without the bars of the system. A swipe from the edge shows them for a moment. */
    private void wide() {
        if (Build.VERSION.SDK_INT >= 30) {
            getWindow().setDecorFitsSystemWindows(false);
            WindowInsetsController c = getWindow().getInsetsController();
            if (c != null) { c.setSystemBarsBehavior(WindowInsetsController.BEHAVIOR_SHOW_TRANSIENT_BARS_BY_SWIPE); c.hide(WindowInsets.Type.systemBars()); }
        } else getWindow().getDecorView().setSystemUiVisibility(View.SYSTEM_UI_FLAG_IMMERSIVE_STICKY | View.SYSTEM_UI_FLAG_FULLSCREEN | View.SYSTEM_UI_FLAG_HIDE_NAVIGATION | View.SYSTEM_UI_FLAG_LAYOUT_STABLE);
    }

    @Override public void onWindowFocusChanged(boolean on) { super.onWindowFocusChanged(on); if (on) wide(); }

    /** The origin of an address, or null. Without a scheme https is meant; http works in the test build only. */
    private static String clean(String typed) {
        String t = typed.trim();
        if (t.isEmpty()) return null;
        if (!t.contains("://")) t = "https://" + t;
        Uri u = Uri.parse(t);
        String scheme = u.getScheme() == null ? "" : u.getScheme().toLowerCase(), host = u.getHost();
        if (host == null || !host.matches("[A-Za-z0-9.-]+") || !(scheme.equals("https") || BuildConfig.DEBUG && scheme.equals("http"))) return null;
        return scheme + "://" + host.toLowerCase() + (u.getPort() > 0 ? ":" + u.getPort() : "");
    }

    /** At the first start the player says how the picture should be; then the files are brought up to date and the game opens. */
    private void begin() {
        if (!kept.contains("picture")) { askPicture(); return; }
        if (store == null) store = new Store(getApplicationContext(), server);
        final Store s = store;
        final int mine = ++turn;
        showCard(getString(R.string.opening));
        ProgressBar bar = new ProgressBar(this, null, android.R.attr.progressBarStyleHorizontal);
        bar.setMax(1000);
        bar.setIndeterminate(true);
        card.addView(bar, new LinearLayout.LayoutParams(dp(260), ViewGroup.LayoutParams.WRAP_CONTENT));
        TextView words = (TextView) card.getChildAt(1);
        new Thread(() -> {
            try {
                s.update((done, all) -> runOnUiThread(() -> {
                    if (mine != turn) return;
                    bar.setIndeterminate(false);
                    bar.setProgress(all == 0 ? 0 : (int) (done * 1000 / all));
                    words.setText(getString(R.string.updating, done / 1048576f, all / 1048576f));
                }));
                runOnUiThread(() -> { if (mine == turn && !isDestroyed()) open(); });
            } catch (IOException e) { runOnUiThread(() -> { if (mine == turn && !isDestroyed()) fail(); }); }
        }, "update").start();
    }

    /** Gigabytes of memory tell best what a phone can draw. */
    private int advised() {
        ActivityManager.MemoryInfo m = new ActivityManager.MemoryInfo();
        getSystemService(ActivityManager.class).getMemoryInfo(m);
        return m.totalMem < 6_500_000_000L ? 0 : 1;
    }

    private void askPicture() {
        showCard(getString(R.string.ask_picture));
        int[] names = { R.string.picture_smooth, R.string.picture_even, R.string.picture_fine };
        for (int k = 0; k < names.length; k++) {
            final int pick = k;
            Button b = button(names[k], v -> { kept.edit().putInt("picture", pick).apply(); begin(); });
            if (k == advised()) { b.setText(getString(R.string.advised, getString(names[k]))); b.setTypeface(b.getTypeface(), android.graphics.Typeface.BOLD); }
            card.addView(b);
        }
    }

    private String picture() {
        int k = Math.max(0, Math.min(PICTURES.length - 1, kept.getInt("picture", 0)));
        ActivityManager.MemoryInfo m = new ActivityManager.MemoryInfo();
        getSystemService(ActivityManager.class).getMemoryInfo(m);
        // An even 30 pictures a second on a phone with little memory, 60 on the others.
        return String.format(java.util.Locale.ROOT, PICTURE, "app-" + k, PICTURES[k], m.totalMem < 3_300_000_000L ? 30 : 60);
    }

    private void open() {
        if (web != null) { root.removeView(web); web.destroy(); }
        failed = false;
        web = new WebView(this);
        web.setBackgroundColor(getColor(R.color.night));
        web.setRendererPriorityPolicy(WebView.RENDERER_PRIORITY_IMPORTANT, false);
        web.setOverScrollMode(View.OVER_SCROLL_NEVER);
        web.setLongClickable(false);
        web.setOnLongClickListener(v -> web.getHitTestResult().getType() != WebView.HitTestResult.EDIT_TEXT_TYPE);
        web.setHapticFeedbackEnabled(false);
        WebSettings s = web.getSettings();
        s.setJavaScriptEnabled(true);
        s.setDomStorageEnabled(true);
        s.setMediaPlaybackRequiresUserGesture(false);
        s.setTextZoom(100);
        s.setUseWideViewPort(true);
        s.setAllowFileAccess(false);
        s.setAllowContentAccess(false);
        s.setUserAgentString(s.getUserAgentString() + " NovaCityApp/" + BuildConfig.VERSION_NAME);
        WebView.setWebContentsDebuggingEnabled(BuildConfig.DEBUG);
        web.setWebViewClient(new Page());
        Set<String> only = Collections.singleton(server);
        if (WebViewFeature.isFeatureSupported(WebViewFeature.WEB_MESSAGE_LISTENER) && WebViewFeature.isFeatureSupported(WebViewFeature.DOCUMENT_START_SCRIPT)) {
            WebViewCompat.addWebMessageListener(web, "NovaApp", only, (view, message, from, main, reply) -> { if (main) hear(message.getData()); });
            WebViewCompat.addDocumentStartJavaScript(web, picture() + LENT, only);
        }
        root.addView(web, new FrameLayout.LayoutParams(ViewGroup.LayoutParams.MATCH_PARENT, ViewGroup.LayoutParams.MATCH_PARENT));
        if (card != null) card.bringToFront();
        web.loadUrl(server + "/");
    }

    private final class Page extends WebViewClient {
        @Override public boolean shouldOverrideUrlLoading(WebView v, WebResourceRequest r) {
            if (!r.isForMainFrame() || server.equals(clean(r.getUrl().toString()))) return false;
            String scheme = r.getUrl().getScheme();
            if ("https".equals(scheme) || "http".equals(scheme) || "mailto".equals(scheme) || "tel".equals(scheme)) visit(r.getUrl());
            return true;
        }
        /** Everything but the world itself is on the phone. */
        @Override public WebResourceResponse shouldInterceptRequest(WebView v, WebResourceRequest r) {
            Uri u = r.getUrl();
            Store s = store;
            if (s == null || !"GET".equals(r.getMethod()) || !server.equals(clean(u.toString()))) return null;
            InputStream in = s.open(u.getPath());
            if (in == null) return null;
            String type = Store.type(Store.name(u.getPath()));
            Map<String, String> say = new HashMap<>();
            say.put("Cache-Control", "no-store");
            say.put("X-Content-Type-Options", "nosniff");
            if (type.equals("text/html") && s.rules() != null) say.put("Content-Security-Policy", s.rules());
            return new WebResourceResponse(type, type.startsWith("text/") || type.contains("json") ? "utf-8" : null, 200, "OK", say, in);
        }
        @Override public void onReceivedError(WebView v, WebResourceRequest r, WebResourceError e) { if (r.isForMainFrame()) fail(); }
        @Override public void onReceivedHttpError(WebView v, WebResourceRequest r, WebResourceResponse e) { if (r.isForMainFrame()) fail(); }
        @Override public void onPageFinished(WebView v, String url) { if (!failed) closeCard(); }
        /** The system took the page's memory back. Without an answer here the whole app would be closed. */
        @Override public boolean onRenderProcessGone(WebView v, RenderProcessGoneDetail d) { if (v == web) { root.removeView(web); web.destroy(); web = null; fail(); } return true; }
    }

    private void fail() {
        failed = true;
        turn++;
        setRequestedOrientation(ActivityInfo.SCREEN_ORIENTATION_USER);
        if (web != null) web.setVisibility(View.INVISIBLE);
        showCard(getString(R.string.unreachable));
        card.addView(button(R.string.again, v -> begin()));
        if (BuildConfig.SERVER.isEmpty()) card.addView(button(R.string.other_address, v -> askAddress()));
    }

    /** What the page asks of the app. */
    private void hear(String text) {
        try {
            JSONObject m = new JSONObject(text == null ? "" : text);
            if (m.has("turn")) {
                String to = m.getString("turn");
                setRequestedOrientation(to.startsWith("landscape") ? ActivityInfo.SCREEN_ORIENTATION_SENSOR_LANDSCAPE : to.startsWith("portrait") ? ActivityInfo.SCREEN_ORIENTATION_SENSOR_PORTRAIT : ActivityInfo.SCREEN_ORIENTATION_USER);
            } else if (m.has("save")) save(m.getString("save"), m.optString("name", "nova-city.png"));
        } catch (Exception e) { tell(R.string.not_saved); }
    }

    private void save(String data, String name) throws Exception {
        int comma = data.indexOf(',');
        if (!data.startsWith("data:image/") || comma < 0) { tell(R.string.not_saved); return; }
        String type = data.substring(5, data.indexOf(';'));
        byte[] bytes = Base64.decode(data.substring(comma + 1), Base64.DEFAULT);
        String file = name.replaceAll("[^\\p{L}\\p{N}. _-]", "_");
        if (Build.VERSION.SDK_INT < 29) {
            // Older phones ask where to put it, so the app needs no right to all files.
            waiting = bytes;
            startActivityForResult(new Intent(Intent.ACTION_CREATE_DOCUMENT).addCategory(Intent.CATEGORY_OPENABLE).setType(type).putExtra(Intent.EXTRA_TITLE, file), SAVE);
            return;
        }
        ContentValues v = new ContentValues();
        v.put(MediaStore.Images.Media.DISPLAY_NAME, file);
        v.put(MediaStore.Images.Media.MIME_TYPE, type);
        v.put(MediaStore.Images.Media.RELATIVE_PATH, "Pictures/Nova City");
        write(getContentResolver().insert(MediaStore.Images.Media.EXTERNAL_CONTENT_URI, v), bytes);
    }

    private void write(Uri to, byte[] bytes) {
        try (OutputStream out = getContentResolver().openOutputStream(to)) { out.write(bytes); tell(R.string.saved); } catch (Exception e) { tell(R.string.not_saved); }
    }

    @Override protected void onActivityResult(int request, int result, Intent data) {
        super.onActivityResult(request, result, data);
        if (request == SAVE && result == RESULT_OK && data != null && data.getData() != null && waiting != null) write(data.getData(), waiting);
        waiting = null;
    }

    @Override public void onBackPressed() {
        if (web != null && !failed && card == null) {
            String path = web.getUrl() == null ? "/" : Uri.parse(web.getUrl()).getPath();
            if (web.canGoBack() && path != null && path.length() > 1) { web.goBack(); return; }
            long now = SystemClock.elapsedRealtime();
            if (now - backAt > 2000) { backAt = now; web.evaluateJavascript(ESCAPE, null); tell(R.string.press_again); return; }
        }
        finish();
    }

    @Override protected void onPause() { super.onPause(); if (web != null) web.onPause(); }
    @Override protected void onResume() { super.onResume(); if (web != null) web.onResume(); }
    @Override protected void onDestroy() { if (web != null) { root.removeView(web); web.destroy(); web = null; } super.onDestroy(); }

    // --- The few things drawn by the app itself ---

    private void askAddress() {
        if (web != null) { root.removeView(web); web.destroy(); web = null; }
        showCard(getString(R.string.ask_address));
        EditText box = new EditText(this);
        box.setHint(R.string.address_hint);
        box.setTextColor(getColor(R.color.paper));
        box.setHintTextColor(getColor(R.color.sun));
        box.setSingleLine();
        box.setInputType(InputType.TYPE_CLASS_TEXT | InputType.TYPE_TEXT_VARIATION_URI);
        box.setText(kept.getString("server", "").replaceFirst("^https://", ""));
        card.addView(box, new LinearLayout.LayoutParams(ViewGroup.LayoutParams.MATCH_PARENT, ViewGroup.LayoutParams.WRAP_CONTENT));
        card.addView(button(R.string.play, v -> {
            String to = clean(box.getText().toString());
            if (to == null) { box.setError(getString(R.string.bad_address)); return; }
            kept.edit().putString("server", server = to).apply();
            store = null;
            begin();
        }));
    }

    private void showCard(String text) {
        closeCard();
        int pad = dp(20);
        card = new LinearLayout(this);
        card.setOrientation(LinearLayout.VERTICAL);
        card.setGravity(Gravity.CENTER);
        card.setPadding(pad, pad, pad, pad);
        card.setBackgroundResource(R.color.night);
        ImageView sign = new ImageView(this);
        sign.setImageResource(R.mipmap.ic_front);
        card.addView(sign, new LinearLayout.LayoutParams(dp(120), dp(120)));
        card.setClickable(true);
        TextView t = new TextView(this);
        t.setText(text);
        t.setTextSize(17);
        t.setTextColor(getColor(R.color.paper));
        t.setGravity(Gravity.CENTER);
        t.setPadding(0, 0, 0, pad / 2);
        card.addView(t);
        root.addView(card, new FrameLayout.LayoutParams(ViewGroup.LayoutParams.MATCH_PARENT, ViewGroup.LayoutParams.MATCH_PARENT));
    }

    private int dp(int n) { return Math.round(n * getResources().getDisplayMetrics().density); }

    private void closeCard() { if (card != null) { root.removeView(card); card = null; } }

    private Button button(int text, View.OnClickListener then) {
        Button b = new Button(this, null, android.R.attr.borderlessButtonStyle);
        b.setText(text);
        b.setAllCaps(false);
        b.setTextSize(17);
        b.setTextColor(getColor(R.color.sun));
        b.setOnClickListener(then);
        return b;
    }

    private void checkEngine() {
        PackageInfo p = WebViewCompat.getCurrentWebViewPackage(this);
        if (p == null || p.versionName == null) return;
        int major;
        try { major = Integer.parseInt(p.versionName.split("\\.")[0]); } catch (NumberFormatException e) { return; }
        if (major >= OLDEST_ENGINE) return;
        new AlertDialog.Builder(this).setMessage(R.string.old_webview).setNegativeButton(R.string.skip, null)
            .setPositiveButton(R.string.update, (d, w) -> visit(Uri.parse("https://play.google.com/store/apps/details?id=" + p.packageName))).show();
    }

    private void visit(Uri to) { try { startActivity(new Intent(Intent.ACTION_VIEW, to)); } catch (ActivityNotFoundException e) { /* nothing on this phone opens it */ } }

    private void tell(int text) { Toast.makeText(this, text, Toast.LENGTH_SHORT).show(); }
}

package com.vantung1606.novacity;

import android.app.Activity;
import android.app.AlertDialog;
import android.content.ActivityNotFoundException;
import android.content.ContentValues;
import android.content.Intent;
import android.content.SharedPreferences;
import android.content.pm.ActivityInfo;
import android.content.pm.PackageInfo;
import android.graphics.Color;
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
import android.widget.LinearLayout;
import android.widget.TextView;
import android.widget.Toast;
import androidx.webkit.WebViewCompat;
import androidx.webkit.WebViewFeature;
import java.io.OutputStream;
import java.util.Collections;
import java.util.Set;
import org.json.JSONObject;

/**
 * The game is the website: this shows it over the whole screen and lends it what a page inside an app does not have by itself,
 * which is turning the phone, saving pictures and the back key. A new version of the game therefore needs no new app.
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

    @Override protected void onCreate(Bundle state) {
        super.onCreate(state);
        kept = getSharedPreferences("nova", MODE_PRIVATE);
        getWindow().addFlags(WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON);
        WindowManager.LayoutParams a = getWindow().getAttributes();
        if (Build.VERSION.SDK_INT >= 28) a.layoutInDisplayCutoutMode = WindowManager.LayoutParams.LAYOUT_IN_DISPLAY_CUTOUT_MODE_SHORT_EDGES;
        getWindow().setAttributes(a);
        root = new FrameLayout(this);
        root.setBackgroundResource(R.color.paper);
        setContentView(root);
        // Where the window lies under the bars, the system no longer makes room for the keyboard by itself.
        root.setOnApplyWindowInsetsListener((v, in) -> {
            if (Build.VERSION.SDK_INT >= 30) v.setPadding(0, 0, 0, in.isVisible(WindowInsets.Type.ime()) ? in.getInsets(WindowInsets.Type.ime()).bottom : 0);
            return in;
        });
        wide();
        server = BuildConfig.SERVER.isEmpty() ? kept.getString("server", "") : clean(BuildConfig.SERVER);
        if (server == null || server.isEmpty()) askAddress(); else open();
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

    private void open() {
        closeCard();
        if (web != null) { root.removeView(web); web.destroy(); }
        failed = false;
        web = new WebView(this);
        web.setBackgroundColor(Color.TRANSPARENT);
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
            WebViewCompat.addDocumentStartJavaScript(web, LENT, only);
        }
        root.addView(web, new FrameLayout.LayoutParams(ViewGroup.LayoutParams.MATCH_PARENT, ViewGroup.LayoutParams.MATCH_PARENT));
        showCard(getString(R.string.opening));
        web.loadUrl(server + "/");
    }

    private final class Page extends WebViewClient {
        @Override public boolean shouldOverrideUrlLoading(WebView v, WebResourceRequest r) {
            if (!r.isForMainFrame() || server.equals(clean(r.getUrl().toString()))) return false;
            String scheme = r.getUrl().getScheme();
            if ("https".equals(scheme) || "http".equals(scheme) || "mailto".equals(scheme) || "tel".equals(scheme)) visit(r.getUrl());
            return true;
        }
        @Override public void onReceivedError(WebView v, WebResourceRequest r, WebResourceError e) { if (r.isForMainFrame()) fail(); }
        @Override public void onReceivedHttpError(WebView v, WebResourceRequest r, WebResourceResponse e) { if (r.isForMainFrame()) fail(); }
        @Override public void onPageFinished(WebView v, String url) { if (!failed) closeCard(); }
        /** The system took the page's memory back. Without an answer here the whole app would be closed. */
        @Override public boolean onRenderProcessGone(WebView v, RenderProcessGoneDetail d) { if (v == web) { root.removeView(web); web.destroy(); web = null; fail(); } return true; }
    }

    private void fail() {
        failed = true;
        setRequestedOrientation(ActivityInfo.SCREEN_ORIENTATION_USER);
        if (web != null) web.setVisibility(View.INVISIBLE);
        showCard(getString(R.string.unreachable));
        card.addView(button(R.string.again, v -> open()));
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
        box.setSingleLine();
        box.setInputType(InputType.TYPE_CLASS_TEXT | InputType.TYPE_TEXT_VARIATION_URI);
        box.setText(kept.getString("server", "").replaceFirst("^https://", ""));
        card.addView(box, new LinearLayout.LayoutParams(ViewGroup.LayoutParams.MATCH_PARENT, ViewGroup.LayoutParams.WRAP_CONTENT));
        card.addView(button(R.string.play, v -> {
            String to = clean(box.getText().toString());
            if (to == null) { box.setError(getString(R.string.bad_address)); return; }
            kept.edit().putString("server", server = to).apply();
            open();
        }));
    }

    private void showCard(String text) {
        closeCard();
        int pad = Math.round(24 * getResources().getDisplayMetrics().density);
        card = new LinearLayout(this);
        card.setOrientation(LinearLayout.VERTICAL);
        card.setGravity(Gravity.CENTER);
        card.setPadding(pad, pad, pad, pad);
        card.setBackgroundResource(R.color.paper);
        card.setClickable(true);
        TextView t = new TextView(this);
        t.setText(text);
        t.setTextSize(17);
        t.setTextColor(getColor(R.color.ink));
        t.setGravity(Gravity.CENTER);
        t.setPadding(0, 0, 0, pad / 2);
        card.addView(t);
        root.addView(card, new FrameLayout.LayoutParams(ViewGroup.LayoutParams.MATCH_PARENT, ViewGroup.LayoutParams.MATCH_PARENT));
    }

    private void closeCard() { if (card != null) { root.removeView(card); card = null; } }

    private Button button(int text, View.OnClickListener then) {
        Button b = new Button(this, null, android.R.attr.borderlessButtonStyle);
        b.setText(text);
        b.setAllCaps(false);
        b.setTextSize(17);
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

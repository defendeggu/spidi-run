package io.github.defendeggu.spidirun;

import android.app.Activity;
import android.content.ActivityNotFoundException;
import android.content.Intent;
import android.content.pm.ApplicationInfo;
import android.net.Uri;
import android.os.Build;
import android.os.Bundle;
import android.view.InputDevice;
import android.view.KeyEvent;
import android.view.View;
import android.view.WindowInsets;
import android.view.WindowInsetsController;
import android.view.WindowManager;
import android.webkit.RenderProcessGoneDetail;
import android.webkit.WebResourceRequest;
import android.webkit.WebResourceResponse;
import android.webkit.WebSettings;
import android.webkit.WebView;
import android.webkit.WebViewClient;
import android.widget.Toast;

import java.io.ByteArrayInputStream;
import java.io.IOException;
import java.util.HashMap;
import java.util.Map;
import java.util.regex.Matcher;
import java.util.regex.Pattern;

/**
 * Spidi Run as an Android app (taken from Spidi Ski): a WebView that carries the built game in its assets.
 * It plays offline and has no permission at all, not even for the internet: stars, times and profiles stay on
 * the device. The page has no access to the app.
 */
public class MainActivity extends Activity {
    /** reserved by Google for content of an app, never a real server; client/src/android.ts knows it too */
    private static final String HOST = "appassets.androidplatform.net";
    private static final String HOME = "https://" + HOST + "/";
    /** like server/src/app.ts; WebAssembly is the physics */
    private static final String CSP = "default-src 'self'; script-src 'self' 'wasm-unsafe-eval'; style-src 'self' 'unsafe-inline'; "
            + "img-src 'self' data: blob:; connect-src 'self'; media-src 'self'; object-src 'none'; base-uri 'self'";
    /** oldest WebView for which Vite builds the game (its default target) */
    private static final int MIN_CHROME = 111;
    private static final long BACK_MS = 2_500;

    private WebView web;
    private long lastBack = -BACK_MS;

    @Override
    @SuppressWarnings("deprecation")
    protected void onCreate(Bundle state) {
        super.onCreate(state);
        getWindow().addFlags(WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON);
        if (Build.VERSION.SDK_INT >= 28) {
            WindowManager.LayoutParams lp = getWindow().getAttributes();
            lp.layoutInDisplayCutoutMode = WindowManager.LayoutParams.LAYOUT_IN_DISPLAY_CUTOUT_MODE_SHORT_EDGES;
            getWindow().setAttributes(lp);
        }
        if ((getApplicationInfo().flags & ApplicationInfo.FLAG_DEBUGGABLE) != 0) WebView.setWebContentsDebuggingEnabled(true);

        web = new WebView(this);
        web.setBackgroundColor(getResources().getColor(R.color.background));
        WebSettings s = web.getSettings();
        s.setJavaScriptEnabled(true);
        s.setDomStorageEnabled(true);
        s.setMediaPlaybackRequiresUserGesture(false);
        s.setAllowFileAccess(false);
        s.setAllowContentAccess(false);
        // the page fits itself to the screen, a large system font would break the menus
        s.setTextZoom(100);
        web.setWebViewClient(new Client());
        setContentView(web);
        web.requestFocus();
        web.loadUrl(HOME);
        Matcher chrome = Pattern.compile("Chrome/(\\d+)").matcher(s.getUserAgentString());
        if (chrome.find() && Integer.parseInt(chrome.group(1)) < MIN_CHROME) Toast.makeText(this, R.string.old_webview, Toast.LENGTH_LONG).show();
    }

    // ---------------------------------------------------------------- pages

    private class Client extends WebViewClient {
        @Override
        public WebResourceResponse shouldInterceptRequest(WebView view, WebResourceRequest request) {
            Uri url = request.getUrl();
            return HOST.equals(url.getHost()) ? asset(url.getPath()) : null;
        }

        @Override
        public boolean shouldOverrideUrlLoading(WebView view, WebResourceRequest request) {
            Uri url = request.getUrl();
            if (HOST.equals(url.getHost())) return false;
            if (!"https".equals(url.getScheme()) && !"http".equals(url.getScheme())) return true;
            // credits, GitHub: the normal browser
            try {
                startActivity(new Intent(Intent.ACTION_VIEW, url));
            } catch (ActivityNotFoundException e) {
                Toast.makeText(MainActivity.this, url.toString(), Toast.LENGTH_LONG).show();
            }
            return true;
        }

        @Override
        public boolean onRenderProcessGone(WebView view, RenderProcessGoneDetail detail) {
            // out of memory: start again instead of being closed by the system
            recreate();
            return true;
        }
    }

    /** A file of the built game (client/dist, packed as assets/game). */
    private WebResourceResponse asset(String path) {
        String file = path == null || path.equals("/") ? "/index.html" : path;
        Map<String, String> headers = new HashMap<>();
        headers.put("Content-Security-Policy", CSP);
        headers.put("X-Content-Type-Options", "nosniff");
        headers.put("Cache-Control", "no-cache");
        if (!file.contains("..")) {
            try {
                String type = type(file);
                boolean text = type.startsWith("text/") || type.endsWith("json");
                return new WebResourceResponse(type, text ? "utf-8" : null, 200, "OK", headers, getAssets().open("game" + file));
            } catch (IOException e) {
                // not there (also /api/…): 404 below
            }
        }
        return new WebResourceResponse("text/plain", "utf-8", 404, "Not Found", headers, new ByteArrayInputStream(new byte[0]));
    }

    private static String type(String file) {
        switch (file.substring(file.lastIndexOf('.') + 1)) {
            case "html": return "text/html";
            case "js": return "text/javascript";
            case "css": return "text/css";
            case "json": return "application/json";
            case "wasm": return "application/wasm";
            case "svg": return "image/svg+xml";
            case "png": return "image/png";
            case "jpg": return "image/jpeg";
            case "woff2": return "font/woff2";
            case "ogg": return "audio/ogg";
            case "glb": return "model/gltf-binary";
            default: return "application/octet-stream";
        }
    }

    // ---------------------------------------------------------------- keys and screen

    /** ○ / B of a gamepad: the page reads it itself. Android would turn it into "Back" as well. */
    @Override
    public boolean dispatchKeyEvent(KeyEvent e) {
        boolean pad = (e.getSource() & InputDevice.SOURCE_GAMEPAD) == InputDevice.SOURCE_GAMEPAD
                || (e.getFlags() & KeyEvent.FLAG_FALLBACK) != 0;
        if (e.getKeyCode() == KeyEvent.KEYCODE_BACK && pad) return true;
        return super.dispatchKeyEvent(e);
    }

    /** Back works like Escape (pause, one menu back); in the main menu twice closes the app. */
    @Override
    @SuppressWarnings("deprecation")
    public void onBackPressed() {
        // the choice of figures is a "main" menu too, recognisable by its class
        web.evaluateJavascript("(() => {"
                + "const inside = !!document.getElementById('ui') && !document.querySelector('.menu.main:not(.figures)');"
                + "if (inside) for (const type of ['keydown', 'keyup']) window.dispatchEvent(new KeyboardEvent(type, { key: 'Escape', code: 'Escape' }));"
                + "return inside; })()", inside -> {
            if ("true".equals(inside)) return;
            long now = android.os.SystemClock.elapsedRealtime();
            if (now - lastBack < BACK_MS) finish();
            else Toast.makeText(this, R.string.back_again, Toast.LENGTH_SHORT).show();
            lastBack = now;
        });
    }

    @Override
    public void onWindowFocusChanged(boolean focused) {
        super.onWindowFocusChanged(focused);
        if (focused) fullScreen();
    }

    @SuppressWarnings("deprecation")
    private void fullScreen() {
        if (Build.VERSION.SDK_INT >= 30) {
            getWindow().setDecorFitsSystemWindows(false);
            WindowInsetsController c = getWindow().getInsetsController();
            if (c == null) return;
            c.setSystemBarsBehavior(WindowInsetsController.BEHAVIOR_SHOW_TRANSIENT_BARS_BY_SWIPE);
            c.hide(WindowInsets.Type.systemBars());
        } else {
            getWindow().getDecorView().setSystemUiVisibility(View.SYSTEM_UI_FLAG_IMMERSIVE_STICKY
                    | View.SYSTEM_UI_FLAG_FULLSCREEN | View.SYSTEM_UI_FLAG_HIDE_NAVIGATION
                    | View.SYSTEM_UI_FLAG_LAYOUT_STABLE | View.SYSTEM_UI_FLAG_LAYOUT_FULLSCREEN
                    | View.SYSTEM_UI_FLAG_LAYOUT_HIDE_NAVIGATION);
        }
    }

    @Override
    protected void onPause() {
        // the page sees that it is hidden and pauses the game
        web.onPause();
        super.onPause();
    }

    @Override
    protected void onResume() {
        super.onResume();
        web.onResume();
    }

    @Override
    protected void onDestroy() {
        web.destroy();
        super.onDestroy();
    }
}

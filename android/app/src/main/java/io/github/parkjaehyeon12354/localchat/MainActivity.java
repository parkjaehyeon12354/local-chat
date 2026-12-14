package io.github.parkjaehyeon12354.localchat;

import android.app.Activity;
import android.content.Intent;
import android.graphics.Insets;
import android.net.Uri;
import android.os.Build;
import android.os.Bundle;
import android.util.Base64;
import android.util.Log;
import android.view.WindowInsets;
import android.webkit.CookieManager;
import android.webkit.ValueCallback;
import android.webkit.WebChromeClient;
import android.webkit.WebResourceRequest;
import android.webkit.WebSettings;
import android.webkit.WebView;
import android.webkit.WebViewClient;
import android.widget.FrameLayout;

import com.chaquo.python.Python;
import com.chaquo.python.android.AndroidPlatform;

import java.io.ByteArrayOutputStream;
import java.io.File;
import java.io.InputStream;
import java.net.HttpURLConnection;
import java.net.URL;
import java.nio.charset.StandardCharsets;
import java.security.MessageDigest;
import java.security.SecureRandom;

import javax.crypto.Mac;
import javax.crypto.spec.SecretKeySpec;

public class MainActivity extends Activity {
    static final String HOME = "http://127.0.0.1:8787/";
    static final int PICK = 1;
    // 액티비티가 다시 만들어져도(회전 등) 서버와 토큰은 프로세스에 하나만
    static volatile boolean serverStarted;
    static volatile String token;

    WebView web;
    ValueCallback<Uri[]> pending;

    @Override
    protected void onCreate(Bundle state) {
        super.onCreate(state);
        web = new WebView(this);
        // Android 15+ (targetSdk 35+) 는 앱을 화면 끝까지 그린다 — 상태바(시계)·내비바·키보드 밑으로
        // 들어간 만큼 바깥 틀에 여백을 줘서 웹뷰를 그 안쪽에 둔다. 웹뷰 자체 padding 은 무시된다.
        FrameLayout root = new FrameLayout(this);
        root.setBackgroundColor(0xFF1F1B24);
        root.addView(web);
        if (Build.VERSION.SDK_INT >= 30) root.setOnApplyWindowInsetsListener((v, in) -> {
            Insets i = in.getInsets(WindowInsets.Type.systemBars() | WindowInsets.Type.displayCutout()
                    | WindowInsets.Type.ime());
            v.setPadding(i.left, i.top, i.right, i.bottom);
            return WindowInsets.CONSUMED;
        });
        setContentView(root);

        WebSettings s = web.getSettings();
        s.setJavaScriptEnabled(true);
        s.setDomStorageEnabled(true);
        // 서버가 같은 기기 안이라 캐시가 얻는 게 없다. 두면 업데이트 뒤에도 옛 페이지가 뜬다
        s.setCacheMode(WebSettings.LOAD_NO_CACHE);

        web.setWebViewClient(new WebViewClient() {
            @Override
            public boolean shouldOverrideUrlLoading(WebView v, WebResourceRequest r) {
                Uri u = r.getUrl();
                // 포트까지 봐야 한다 — 쿠키는 포트를 안 가려서, 같은 폰의 다른 앱이 연 127.0.0.1:다른포트 가
                // 웹뷰 안에서 열리면 토큰 쿠키를 받아 간다
                if ("127.0.0.1".equals(u.getHost()) && u.getPort() == 8787) return false;
                // 바깥 링크는 브라우저로 — 앱 안에서 엉뚱한 사이트가 서버 API 를 부르지 못하게
                try { startActivity(new Intent(Intent.ACTION_VIEW, u)); } catch (Exception ignored) { }
                return true;
            }
        });
        web.setWebChromeClient(new WebChromeClient() {
            @Override
            public boolean onShowFileChooser(WebView v, ValueCallback<Uri[]> cb, FileChooserParams p) {
                if (pending != null) pending.onReceiveValue(null);
                pending = cb;
                try {
                    startActivityForResult(p.createIntent(), PICK);
                } catch (Exception e) {
                    pending = null;
                    return false;
                }
                return true;
            }
        });

        if (state != null) {
            web.restoreState(state);
            return;
        }
        note("서버를 켜는 중…");
        startServer();
        new Thread(() -> {
            // 서버는 모델 목록을 먼저 받아 온 뒤에 포트를 연다 — 열릴 때까지 기다린다.
            // 열렸다고 바로 믿지 않는다: 같은 폰의 다른 앱이 8787 을 먼저 차지했을 수 있다.
            // 토큰을 아는 우리 서버만 nonce 의 HMAC 을 맞힌다 — 맞을 때만 (쿠키를 실어) 연다.
            for (int i = 0; i < 600; i++) {
                int r = hello(MainActivity.token);
                if (r == 1) { runOnUiThread(() -> web.loadUrl(HOME)); return; }
                if (r == -1) { runOnUiThread(() -> note(PORT_TAKEN)); return; }
                try { Thread.sleep(200); } catch (InterruptedException ie) { return; }
            }
        }).start();
    }

    static final String PORT_TAKEN = "다른 앱이 8787 포트를 쓰고 있어요. 그 앱을 끄고 로컬챗을 다시 여세요.";

    /** 안내 한 줄. loadData 는 본문을 URL 로 읽어 '#'(색 코드)에서 잘리므로 WithBaseURL 을 쓴다 */
    void note(String text) {
        web.loadDataWithBaseURL(null, "<meta name=viewport content='width=device-width'>"
                + "<body style='background:#1f1b24;color:#ddd;font:18px sans-serif;padding:2em;"
                + "white-space:pre-wrap'>" + text + "</body>", "text/html", "utf-8", null);
    }

    /** 1 = 우리 서버, 0 = 아직 안 열림, -1 = 다른 무언가가 8787 에 있다 */
    static int hello(String token) {
        byte[] nb = new byte[16];
        new SecureRandom().nextBytes(nb);
        StringBuilder n = new StringBuilder();
        for (byte b : nb) n.append(String.format("%02x", b));
        HttpURLConnection c = null;
        try {
            c = (HttpURLConnection) new URL(HOME + "__hello?n=" + n).openConnection();
            c.setConnectTimeout(300);
            c.setReadTimeout(2000);
            if (c.getResponseCode() != 200) return -1;
            ByteArrayOutputStream buf = new ByteArrayOutputStream();
            try (InputStream in = c.getInputStream()) {
                byte[] chunk = new byte[256];
                for (int k; (k = in.read(chunk)) > 0 && buf.size() < 1024; ) buf.write(chunk, 0, k);
            }
            String got = buf.toString("US-ASCII").trim();
            Mac mac = Mac.getInstance("HmacSHA256");
            mac.init(new SecretKeySpec(token.getBytes(StandardCharsets.US_ASCII), "HmacSHA256"));
            StringBuilder want = new StringBuilder();
            for (byte b : mac.doFinal(n.toString().getBytes(StandardCharsets.US_ASCII)))
                want.append(String.format("%02x", b));
            return MessageDigest.isEqual(want.toString().getBytes(), got.getBytes()) ? 1 : -1;
        } catch (Exception e) {
            return 0;     // 아직 안 열림(연결 거부) 등 — 다시 시도
        } finally {
            if (c != null) c.disconnect();
        }
    }

    void startServer() {
        if (serverStarted) return;
        serverStarted = true;
        if (!Python.isStarted()) Python.start(new AndroidPlatform(this));
        String data = new File(getFilesDir(), "data").getAbsolutePath();
        // 켤 때마다 새 토큰. 웹뷰만 이 쿠키를 갖고, 같은 폰의 다른 앱은 서버에 못 붙는다
        byte[] b = new byte[32];
        new SecureRandom().nextBytes(b);
        token = Base64.encodeToString(b, Base64.URL_SAFE | Base64.NO_WRAP | Base64.NO_PADDING);
        String token = MainActivity.token;
        CookieManager.getInstance().setCookie(HOME, "lc=" + token + "; Path=/; HttpOnly; SameSite=Strict");
        CookieManager.getInstance().flush();
        new Thread(() -> {
            try {
                Python.getInstance().getModule("android_main").callAttr("main", data, token);
            } catch (Exception e) {
                Log.e("localchat", "server died", e);
                String raw = String.valueOf(e.getMessage());
                String msg = raw.contains("Address already in use") ? PORT_TAKEN
                        : "서버가 멈췄어요\n\n" + raw.replace("&", "&amp;").replace("<", "&lt;");
                runOnUiThread(() -> note(msg));
            }
        }, "server").start();
    }

    @Override
    protected void onActivityResult(int req, int res, Intent data) {
        if (req == PICK && pending != null) {
            pending.onReceiveValue(WebChromeClient.FileChooserParams.parseResult(res, data));
            pending = null;
        }
    }

    @Override
    protected void onResume() {
        super.onResume();
        // 브라우저에서 구글 로그인하고 돌아온 순간. 받아 둔 코드가 있으면 설정 페이지가 마무리한다
        if (web != null) web.evaluateJavascript("window.agState && agState()", null);
    }

    @Override
    protected void onSaveInstanceState(Bundle out) {
        super.onSaveInstanceState(out);
        web.saveState(out);
    }

    @Override
    public void onBackPressed() {
        if (web.canGoBack()) web.goBack();
        else super.onBackPressed();
    }
}

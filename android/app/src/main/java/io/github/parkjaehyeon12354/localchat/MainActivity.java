package io.github.parkjaehyeon12354.localchat;

import android.app.Activity;
import android.content.Intent;
import android.net.Uri;
import android.os.Bundle;
import android.util.Base64;
import android.util.Log;
import android.webkit.CookieManager;
import android.webkit.ValueCallback;
import android.webkit.WebChromeClient;
import android.webkit.WebResourceRequest;
import android.webkit.WebSettings;
import android.webkit.WebView;
import android.webkit.WebViewClient;

import com.chaquo.python.Python;
import com.chaquo.python.android.AndroidPlatform;

import java.io.File;
import java.net.InetSocketAddress;
import java.net.Socket;
import java.security.SecureRandom;

public class MainActivity extends Activity {
    static final String HOME = "http://127.0.0.1:8787/";
    static final int PICK = 1;
    // 액티비티가 다시 만들어져도(회전 등) 서버는 프로세스에 하나만
    static volatile boolean serverStarted;

    WebView web;
    ValueCallback<Uri[]> pending;

    @Override
    protected void onCreate(Bundle state) {
        super.onCreate(state);
        web = new WebView(this);
        setContentView(web);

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
        web.loadData("<body style='background:#1f1b24;color:#ddd;font:18px sans-serif;"
                + "display:grid;place-items:center;height:90vh'>서버를 켜는 중…</body>",
                "text/html; charset=utf-8", null);
        startServer();
        new Thread(() -> {
            // 서버는 모델 목록을 먼저 받아 온 뒤에 포트를 연다 — 열릴 때까지 기다린다
            for (int i = 0; i < 600; i++) {
                try (Socket so = new Socket()) {
                    so.connect(new InetSocketAddress("127.0.0.1", 8787), 300);
                    runOnUiThread(() -> web.loadUrl(HOME));
                    return;
                } catch (Exception e) {
                    try { Thread.sleep(200); } catch (InterruptedException ie) { return; }
                }
            }
        }).start();
    }

    void startServer() {
        if (serverStarted) return;
        serverStarted = true;
        if (!Python.isStarted()) Python.start(new AndroidPlatform(this));
        String data = new File(getFilesDir(), "data").getAbsolutePath();
        // 켤 때마다 새 토큰. 웹뷰만 이 쿠키를 갖고, 같은 폰의 다른 앱은 서버에 못 붙는다
        byte[] b = new byte[32];
        new SecureRandom().nextBytes(b);
        String token = Base64.encodeToString(b, Base64.URL_SAFE | Base64.NO_WRAP | Base64.NO_PADDING);
        CookieManager.getInstance().setCookie(HOME, "lc=" + token + "; Path=/; HttpOnly; SameSite=Strict");
        CookieManager.getInstance().flush();
        new Thread(() -> {
            try {
                Python.getInstance().getModule("android_main").callAttr("main", data, token);
            } catch (Exception e) {
                Log.e("localchat", "server died", e);
                String msg = String.valueOf(e.getMessage()).replace("<", "&lt;");
                runOnUiThread(() -> web.loadData("<pre style='white-space:pre-wrap'>서버가 멈췄어요\n\n"
                        + msg + "</pre>", "text/html; charset=utf-8", null));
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

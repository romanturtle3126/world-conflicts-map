package com.aaron.ukraineopsmap;

import android.content.Intent;
import android.net.Uri;
import android.os.Build;
import android.os.Bundle;
import android.provider.Settings;
import android.webkit.JavascriptInterface;
import android.webkit.WebView;
import androidx.core.content.FileProvider;
import com.getcapacitor.BridgeActivity;
import java.io.File;
import java.io.FileOutputStream;
import java.io.InputStream;
import java.net.HttpURLConnection;
import java.net.URL;

public class MainActivity extends BridgeActivity {
    // In-app updater bridge (same pattern as the Proof Tracker / Vitality apps):
    // the web layer checks GitHub Releases; this bridge only downloads the APK
    // the web layer names and hands it to Android's own install prompt.
    @Override
    public void onCreate(Bundle savedInstanceState) {
        super.onCreate(savedInstanceState);
        WebView wv = getBridge().getWebView();
        if (wv != null) wv.addJavascriptInterface(new WarUpdate(), "WarUpdate");
    }

    private void notifyUpdate(String state) {
        runOnUiThread(() -> {
            WebView wv = getBridge().getWebView();
            if (wv != null) wv.evaluateJavascript(
                "window.__WCM_UPDATE_EVENT__&&window.__WCM_UPDATE_EVENT__('" + state + "')", null);
        });
    }

    public class WarUpdate {
        // Open a link with the system handler (ACTION_VIEW): used for Spotify
        // episode links, which Android routes to the Spotify app when installed
        // (open.spotify.com is a verified App Link domain for Spotify), keeping
        // the ?t= timestamp. Other links keep using the in-app browser.
        @JavascriptInterface
        public void openExternal(String url) {
            try {
                Intent i = new Intent(Intent.ACTION_VIEW, Uri.parse(url));
                i.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
                startActivity(i);
            } catch (Exception ignored) {}
        }

        @JavascriptInterface
        public void installFromUrl(String url) {
            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O
                    && !getPackageManager().canRequestPackageInstalls()) {
                Intent i = new Intent(Settings.ACTION_MANAGE_UNKNOWN_APP_SOURCES,
                        Uri.parse("package:" + getPackageName()));
                i.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
                startActivity(i);
                notifyUpdate("need-permission");
                return;
            }
            new Thread(() -> {
                try {
                    File out = new File(getCacheDir(), "update.apk");
                    HttpURLConnection c = (HttpURLConnection) new URL(url).openConnection();
                    c.setInstanceFollowRedirects(true);
                    c.connect();
                    if (c.getResponseCode() != 200) throw new Exception("HTTP " + c.getResponseCode());
                    try (InputStream in = c.getInputStream();
                         FileOutputStream fos = new FileOutputStream(out)) {
                        byte[] buf = new byte[65536];
                        int n;
                        while ((n = in.read(buf)) > 0) fos.write(buf, 0, n);
                    }
                    Uri uri = FileProvider.getUriForFile(MainActivity.this,
                            getPackageName() + ".fileprovider", out);
                    Intent i = new Intent(Intent.ACTION_VIEW);
                    i.setDataAndType(uri, "application/vnd.android.package-archive");
                    i.addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION | Intent.FLAG_ACTIVITY_NEW_TASK);
                    notifyUpdate("started");
                    startActivity(i);
                } catch (Exception e) {
                    notifyUpdate("failed");
                }
            }).start();
        }
    }
}

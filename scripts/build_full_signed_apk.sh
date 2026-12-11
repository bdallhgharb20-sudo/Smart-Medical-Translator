#!/bin/bash
set -e

echo "=========================================================="
echo " Building & Signing Smart Medical Translator Android APK"
echo "=========================================================="

BUILD_DIR="/tmp/apk_builder"
rm -rf "$BUILD_DIR"
mkdir -p "$BUILD_DIR"/gen \
         "$BUILD_DIR"/bin/classes \
         "$BUILD_DIR"/res/values \
         "$BUILD_DIR"/res/drawable-xxhdpi \
         "$BUILD_DIR"/res/mipmap-xxhdpi \
         "$BUILD_DIR"/src/com/smartmedicaltranslator/app \
         "$BUILD_DIR"/assets/www \
         "$BUILD_DIR"/assets/tessdata

# 1. Android Resources
cat << 'XML' > "$BUILD_DIR"/res/values/strings.xml
<?xml version="1.0" encoding="utf-8"?>
<resources>
    <string name="app_name">المترجم الطبي الذكي</string>
</resources>
XML

cat << 'XML' > "$BUILD_DIR"/res/values/styles.xml
<?xml version="1.0" encoding="utf-8"?>
<resources>
    <style name="AppTheme" parent="@android:style/Theme.NoTitleBar">
        <item name="android:windowBackground">@android:color/white</item>
    </style>
</resources>
XML

# Copy App Icons
if [ -f public/pwa-192x192.png ]; then
    cp public/pwa-192x192.png "$BUILD_DIR"/res/drawable-xxhdpi/ic_launcher.png
    cp public/pwa-192x192.png "$BUILD_DIR"/res/mipmap-xxhdpi/ic_launcher.png
    cp public/pwa-192x192.png "$BUILD_DIR"/res/mipmap-xxhdpi/ic_launcher_round.png
fi

# 2. Android Manifest (with Camera, Storage/Media & Hardware acceleration)
cat << 'XML' > "$BUILD_DIR"/AndroidManifest.xml
<?xml version="1.0" encoding="utf-8"?>
<manifest xmlns:android="http://schemas.android.com/apk/res/android"
    package="com.smartmedicaltranslator.app"
    android:versionCode="2"
    android:versionName="2.0.0">

    <uses-sdk android:minSdkVersion="24" android:targetSdkVersion="34" />

    <uses-permission android:name="android.permission.INTERNET" />
    <uses-permission android:name="android.permission.ACCESS_NETWORK_STATE" />
    <uses-permission android:name="android.permission.CAMERA" />
    <uses-permission android:name="android.permission.READ_EXTERNAL_STORAGE" />
    <uses-permission android:name="android.permission.READ_MEDIA_IMAGES" />

    <uses-feature android:name="android.hardware.camera" android:required="false" />
    <uses-feature android:name="android.hardware.camera.autofocus" android:required="false" />

    <application
        android:label="@string/app_name"
        android:icon="@mipmap/ic_launcher"
        android:theme="@style/AppTheme"
        android:hardwareAccelerated="true"
        android:usesCleartextTraffic="true"
        android:allowBackup="true">
        <activity
            android:name=".MainActivity"
            android:label="@string/app_name"
            android:configChanges="orientation|screenSize|keyboardHidden"
            android:exported="true">
            <intent-filter>
                <action android:name="android.intent.action.MAIN" />
                <category android:name="android.intent.category.LAUNCHER" />
            </intent-filter>
        </activity>
    </application>
</manifest>
XML

# 3. Native Android Activity (HTTPS Virtual Asset Origin + Runtime Permissions + File Chooser)
cat << 'JAVA' > "$BUILD_DIR"/src/com/smartmedicaltranslator/app/MainActivity.java
package com.smartmedicaltranslator.app;

import android.Manifest;
import android.annotation.SuppressLint;
import android.app.Activity;
import android.content.ClipData;
import android.content.Intent;
import android.content.pm.PackageManager;
import android.net.Uri;
import android.os.Build;
import android.os.Bundle;
import android.view.KeyEvent;
import android.view.Window;
import android.webkit.PermissionRequest;
import android.webkit.ValueCallback;
import android.webkit.WebChromeClient;
import android.webkit.WebResourceRequest;
import android.webkit.WebResourceResponse;
import android.webkit.WebSettings;
import android.webkit.WebView;
import android.webkit.WebViewClient;
import java.io.InputStream;
import java.util.ArrayList;
import java.util.HashMap;
import java.util.List;
import java.util.Map;

public class MainActivity extends Activity {
    private static final int FILE_CHOOSER_REQ = 2001;
    private static final int PERMISSION_REQ = 1001;
    private static final String APP_ORIGIN = "https://appassets.androidplatform.net";
    private WebView webView;
    private ValueCallback<Uri[]> filePathCallback;

    @SuppressLint("SetJavaScriptEnabled")
    @Override
    protected void onCreate(Bundle savedInstanceState) {
        super.onCreate(savedInstanceState);
        requestWindowFeature(Window.FEATURE_NO_TITLE);

        requestNeededPermissions();

        webView = new WebView(this);
        setContentView(webView);

        WebSettings settings = webView.getSettings();
        settings.setJavaScriptEnabled(true);
        settings.setDomStorageEnabled(true);
        settings.setDatabaseEnabled(true);
        settings.setAllowFileAccess(true);
        settings.setAllowContentAccess(true);
        settings.setLoadWithOverviewMode(true);
        settings.setUseWideViewPort(true);
        settings.setMediaPlaybackRequiresUserGesture(false);
        settings.setCacheMode(WebSettings.LOAD_DEFAULT);

        webView.setWebViewClient(new WebViewClient() {
            @Override
            public boolean shouldOverrideUrlLoading(WebView view, String url) {
                Uri uri = url != null ? Uri.parse(url) : null;
                if (uri != null && "appassets.androidplatform.net".equals(uri.getHost())) {
                    return false;
                }
                if (uri != null && ("http".equals(uri.getScheme()) || "https".equals(uri.getScheme()))) {
                    try {
                        startActivity(new Intent(Intent.ACTION_VIEW, uri));
                    } catch (Exception ignored) {}
                    return true;
                }
                return false;
            }

            @Override
            public WebResourceResponse shouldInterceptRequest(WebView view, WebResourceRequest request) {
                Uri uri = request.getUrl();
                if (uri != null && "appassets.androidplatform.net".equals(uri.getHost())) {
                    String path = uri.getPath();
                    if (path == null || path.equals("/") || path.isEmpty()) {
                        path = "/index.html";
                    }
                    String assetPath = null;
                    if (path.startsWith("/tessdata/")) {
                        assetPath = path.substring(1);
                    } else {
                        assetPath = "www" + path;
                    }
                    try {
                        InputStream stream = getAssets().open(assetPath);
                        String mimeType = detectMimeType(path);
                        Map<String, String> headers = new HashMap<String, String>();
                        headers.put("Access-Control-Allow-Origin", "*");
                        return new WebResourceResponse(mimeType, "UTF-8", 200, "OK", headers, stream);
                    } catch (Exception ignored) {
                        if (!path.contains(".")) {
                            try {
                                InputStream fallback = getAssets().open("www/index.html");
                                return new WebResourceResponse("text/html", "UTF-8", fallback);
                            } catch (Exception ignored2) {}
                        }
                    }
                }
                return super.shouldInterceptRequest(view, request);
            }
        });

        webView.setWebChromeClient(new WebChromeClient() {
            @Override
            public void onPermissionRequest(final PermissionRequest request) {
                runOnUiThread(new Runnable() {
                    @Override
                    public void run() {
                        request.grant(request.getResources());
                    }
                });
            }

            @Override
            public boolean onShowFileChooser(
                WebView webView,
                ValueCallback<Uri[]> filePathCallback,
                FileChooserParams fileChooserParams
            ) {
                if (MainActivity.this.filePathCallback != null) {
                    MainActivity.this.filePathCallback.onReceiveValue(null);
                }
                MainActivity.this.filePathCallback = filePathCallback;
                try {
                    Intent intent = fileChooserParams.createIntent();
                    startActivityForResult(intent, FILE_CHOOSER_REQ);
                    return true;
                } catch (Exception e) {
                    MainActivity.this.filePathCallback = null;
                    return false;
                }
            }
        });

        webView.loadUrl(APP_ORIGIN + "/index.html");
    }

    private String detectMimeType(String path) {
        String lower = path.toLowerCase();
        if (lower.endsWith(".js") || lower.endsWith(".mjs")) return "application/javascript";
        if (lower.endsWith(".css")) return "text/css";
        if (lower.endsWith(".html")) return "text/html";
        if (lower.endsWith(".json")) return "application/json";
        if (lower.endsWith(".png")) return "image/png";
        if (lower.endsWith(".jpg") || lower.endsWith(".jpeg")) return "image/jpeg";
        if (lower.endsWith(".svg")) return "image/svg+xml";
        if (lower.endsWith(".wasm")) return "application/wasm";
        if (lower.endsWith(".bin") || lower.endsWith(".traineddata")) return "application/octet-stream";
        return "application/octet-stream";
    }

    private void requestNeededPermissions() {
        if (Build.VERSION.SDK_INT >= 23) {
            List<String> needed = new ArrayList<String>();
            if (checkSelfPermission(Manifest.permission.CAMERA) != PackageManager.PERMISSION_GRANTED) {
                needed.add(Manifest.permission.CAMERA);
            }
            if (Build.VERSION.SDK_INT >= 33) {
                if (checkSelfPermission("android.permission.READ_MEDIA_IMAGES") != PackageManager.PERMISSION_GRANTED) {
                    needed.add("android.permission.READ_MEDIA_IMAGES");
                }
            } else if (checkSelfPermission(Manifest.permission.READ_EXTERNAL_STORAGE) != PackageManager.PERMISSION_GRANTED) {
                needed.add(Manifest.permission.READ_EXTERNAL_STORAGE);
            }
            if (!needed.isEmpty()) {
                requestPermissions(needed.toArray(new String[0]), PERMISSION_REQ);
            }
        }
    }

    @Override
    protected void onActivityResult(int requestCode, int resultCode, Intent data) {
        if (requestCode == FILE_CHOOSER_REQ) {
            if (filePathCallback == null) return;
            Uri[] results = null;
            if (resultCode == RESULT_OK && data != null) {
                String dataString = data.getDataString();
                ClipData clipData = data.getClipData();
                if (clipData != null) {
                    results = new Uri[clipData.getItemCount()];
                    for (int i = 0; i < clipData.getItemCount(); i++) {
                        results[i] = clipData.getItemAt(i).getUri();
                    }
                } else if (dataString != null) {
                    results = new Uri[]{ Uri.parse(dataString) };
                }
            }
            filePathCallback.onReceiveValue(results);
            filePathCallback = null;
            return;
        }
        super.onActivityResult(requestCode, resultCode, data);
    }

    @Override
    public boolean onKeyDown(int keyCode, KeyEvent event) {
        if ((keyCode == KeyEvent.KEYCODE_BACK) && webView != null && webView.canGoBack()) {
            webView.goBack();
            return true;
        }
        return super.onKeyDown(keyCode, event);
    }
}
JAVA

echo "[INFO] Compiling R.java..."
aapt package -m -J "$BUILD_DIR"/gen \
    -M "$BUILD_DIR"/AndroidManifest.xml \
    -S "$BUILD_DIR"/res \
    -I /usr/lib/android-sdk/platforms/android-23/android.jar

echo "[INFO] Compiling Java source files (Java 8 target)..."
javac -source 8 -target 8 \
    -cp /usr/lib/android-sdk/platforms/android-23/android.jar:"$BUILD_DIR"/gen \
    -d "$BUILD_DIR"/bin/classes \
    "$BUILD_DIR"/src/com/smartmedicaltranslator/app/MainActivity.java \
    "$BUILD_DIR"/gen/com/smartmedicaltranslator/app/R.java

echo "[INFO] Generating DEX bytecode with dalvik-exchange..."
/usr/bin/dalvik-exchange --dex --output="$BUILD_DIR"/bin/classes.dex "$BUILD_DIR"/bin/classes

echo "[INFO] Building fresh production web bundle (npm run build)..."
npm run build

echo "[INFO] Bundling Web App Assets..."
cp -r dist/* "$BUILD_DIR"/assets/www/
rm -f "$BUILD_DIR"/assets/www/*.zip "$BUILD_DIR"/assets/www/*.apk "$BUILD_DIR"/assets/www/*.idsig

echo "[INFO] Bundling Medical OCR Engine..."
if [ -f eng.traineddata ]; then
    cp eng.traineddata "$BUILD_DIR"/assets/tessdata/eng.traineddata
fi

echo "[INFO] Packaging APK with aapt..."
aapt package -f -m -0 bin -0 dat -0 traineddata -0 json \
    -F "$BUILD_DIR"/bin/unsigned.apk \
    -M "$BUILD_DIR"/AndroidManifest.xml \
    -S "$BUILD_DIR"/res \
    -A "$BUILD_DIR"/assets \
    -I /usr/lib/android-sdk/platforms/android-23/android.jar

echo "[INFO] Adding classes.dex to APK..."
cd "$BUILD_DIR"/bin
aapt add unsigned.apk classes.dex
cd - > /dev/null

echo "[INFO] Aligning APK with zipalign..."
zipalign -f -p 4 "$BUILD_DIR"/bin/unsigned.apk "$BUILD_DIR"/bin/aligned.apk

echo "[INFO] Generating/Using release keystore (gharb_release_key)..."
KEYSTORE="android/app/gharb_release_key.jks"
STORE_PASS="${SIGNING_STORE_PASSWORD:-gharb2026}"
KEY_PASS="${SIGNING_KEY_PASSWORD:-gharb2026}"
if [ ! -f "$KEYSTORE" ]; then
    keytool -genkeypair -v -keystore "$KEYSTORE" -alias gharb_release_key \
        -keyalg RSA -keysize 2048 -validity 10000 \
        -storepass "$STORE_PASS" -keypass "$KEY_PASS" \
        -dname "CN=Abdallah Gharb, OU=Medical Tech, O=Smart Medical Translator, L=Cairo, ST=Medical, C=EG"
fi

echo "[INFO] Signing APK with apksigner (v1, v2, v3)..."
apksigner sign --ks "$KEYSTORE" \
    --ks-key-alias gharb_release_key \
    --ks-pass "pass:$STORE_PASS" \
    --key-pass "pass:$KEY_PASS" \
    --v1-signing-enabled true --v2-signing-enabled true --v3-signing-enabled true \
    --out public/SmartMedicalTranslator.apk "$BUILD_DIR"/bin/aligned.apk

cp public/SmartMedicalTranslator.apk dist/SmartMedicalTranslator.apk
if [ -f public/SmartMedicalTranslator.apk.idsig ]; then
    cp public/SmartMedicalTranslator.apk.idsig dist/SmartMedicalTranslator.apk.idsig
fi

echo "[INFO] Verifying APK signature..."
apksigner verify --verbose public/SmartMedicalTranslator.apk

echo "=========================================================="
echo " SUCCESS! Signed Android APK generated:"
ls -lh public/SmartMedicalTranslator.apk android/app/gharb_release_key.jks
echo "=========================================================="

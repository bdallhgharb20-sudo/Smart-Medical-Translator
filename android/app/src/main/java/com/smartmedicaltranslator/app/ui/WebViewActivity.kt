package com.smartmedicaltranslator.app.ui

import android.Manifest
import android.annotation.SuppressLint
import android.app.Activity
import android.content.ContentValues
import android.content.Context
import android.content.Intent
import android.content.pm.PackageManager
import android.graphics.Bitmap
import android.media.MediaScannerConnection
import android.net.ConnectivityManager
import android.net.NetworkCapabilities
import android.net.Uri
import android.os.Build
import android.os.Bundle
import android.os.Environment
import android.provider.MediaStore
import android.util.Base64
import android.webkit.CookieManager
import android.webkit.JavascriptInterface
import android.webkit.PermissionRequest
import android.webkit.URLUtil
import android.webkit.ValueCallback
import android.webkit.WebChromeClient
import android.webkit.WebResourceRequest
import android.webkit.WebResourceResponse
import android.webkit.WebSettings
import android.webkit.WebView
import android.webkit.WebViewClient
import android.widget.Toast
import androidx.activity.ComponentActivity
import androidx.activity.result.contract.ActivityResultContracts
import androidx.core.app.ActivityCompat
import androidx.core.content.ContextCompat
import com.smartmedicaltranslator.app.SmartMedicalApp
import org.json.JSONObject
import java.io.File
import java.io.FileOutputStream
import java.net.HttpURLConnection
import java.net.URL
import java.nio.charset.StandardCharsets
import java.util.concurrent.ExecutorService
import java.util.concurrent.Executors

/**
 * Hybrid Offline-First Activity for Smart Medical Translator.
 * Loads bundled React + PDF + Tesseract assets locally from assets/www & assets/tessdata,
 * provides native async HTTP transport + MediaStore Downloads + persistent SharedPreferences vault.
 */
class WebViewActivity : ComponentActivity() {

    companion object {
        const val LOCAL_ORIGIN_HOST = "appassets.androidplatform.net"
        const val PREFS_VAULT_NAME = "smt_secure_vault"
        const val PREFS_VAULT_KEY = "local_ai_vault_json"
        const val PREFS_VERSION_KEY = "last_installed_version_code"
    }

    private lateinit var webView: WebView
    private var filePathCallback: ValueCallback<Array<Uri>>? = null
    private val httpExecutor: ExecutorService = Executors.newCachedThreadPool()

    private val fileChooserLauncher = registerForActivityResult(
        ActivityResultContracts.StartActivityForResult()
    ) { result ->
        val results: Array<Uri>? = if (result.resultCode == Activity.RESULT_OK && result.data != null) {
            val dataString = result.data?.dataString
            val clipData = result.data?.clipData
            when {
                clipData != null -> Array(clipData.itemCount) { i -> clipData.getItemAt(i).uri }
                dataString != null -> arrayOf(Uri.parse(dataString))
                else -> null
            }
        } else null
        filePathCallback?.onReceiveValue(results)
        filePathCallback = null
    }

    inner class AndroidNativeBridge {
        @JavascriptInterface
        fun getApiBaseUrl(): String = ""

        @JavascriptInterface
        fun getAppVersion(): String {
            return try {
                packageManager.getPackageInfo(packageName, 0).versionName ?: "2.2.0"
            } catch (_: Exception) {
                "2.2.0"
            }
        }

        @JavascriptInterface
        fun isNetworkAvailable(): Boolean {
            return try {
                val cm = getSystemService(Context.CONNECTIVITY_SERVICE) as? ConnectivityManager
                    ?: return true
                if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.M) {
                    val active = cm.activeNetwork
                    if (active != null) {
                        val caps = cm.getNetworkCapabilities(active)
                        if (caps != null && (
                                caps.hasCapability(NetworkCapabilities.NET_CAPABILITY_INTERNET) ||
                                    caps.hasTransport(NetworkCapabilities.TRANSPORT_WIFI) ||
                                    caps.hasTransport(NetworkCapabilities.TRANSPORT_CELLULAR) ||
                                    caps.hasTransport(NetworkCapabilities.TRANSPORT_ETHERNET) ||
                                    caps.hasTransport(NetworkCapabilities.TRANSPORT_VPN)
                            )
                        ) {
                            return true
                        }
                    }
                    // Fallback: check all registered networks (helps on VPN/OEM ROM quirks)
                    @Suppress("DEPRECATION")
                    for (net in cm.allNetworks) {
                        val caps = cm.getNetworkCapabilities(net) ?: continue
                        if (caps.hasCapability(NetworkCapabilities.NET_CAPABILITY_INTERNET) ||
                            caps.hasTransport(NetworkCapabilities.TRANSPORT_WIFI) ||
                            caps.hasTransport(NetworkCapabilities.TRANSPORT_CELLULAR)
                        ) {
                            return true
                        }
                    }
                    false
                } else {
                    @Suppress("DEPRECATION")
                    cm.activeNetworkInfo?.isConnected == true
                }
            } catch (_: Exception) {
                true
            }
        }

        @JavascriptInterface
        fun saveLocalVault(json: String) {
            try {
                getSharedPreferences(PREFS_VAULT_NAME, Context.MODE_PRIVATE)
                    .edit()
                    .putString(PREFS_VAULT_KEY, json)
                    .apply()
            } catch (_: Exception) {
                // ignore storage failure
            }
        }

        @JavascriptInterface
        fun loadLocalVault(): String {
            return try {
                getSharedPreferences(PREFS_VAULT_NAME, Context.MODE_PRIVATE)
                    .getString(PREFS_VAULT_KEY, "") ?: ""
            } catch (_: Exception) {
                ""
            }
        }

        @JavascriptInterface
        fun saveAppSetting(key: String, value: String) {
            try {
                val cleanKey = key.trim().take(80)
                if (cleanKey.isEmpty()) return
                val editor = getSharedPreferences(PREFS_VAULT_NAME, Context.MODE_PRIVATE).edit()
                if (value.isEmpty()) {
                    editor.remove("setting_$cleanKey")
                } else {
                    editor.putString("setting_$cleanKey", value)
                }
                editor.apply()
            } catch (_: Exception) {
                // ignore
            }
        }

        @JavascriptInterface
        fun loadAppSetting(key: String): String {
            return try {
                val cleanKey = key.trim().take(80)
                if (cleanKey.isEmpty()) return ""
                getSharedPreferences(PREFS_VAULT_NAME, Context.MODE_PRIVATE)
                    .getString("setting_$cleanKey", "") ?: ""
            } catch (_: Exception) {
                ""
            }
        }

        @JavascriptInterface
        fun httpRequestAsync(
            requestId: String,
            urlStr: String,
            method: String,
            headersJson: String,
            bodyStr: String
        ) {
            httpExecutor.execute {
                val resultJson = JSONObject()
                var conn: HttpURLConnection? = null
                try {
                    val parsedUrl = URL(urlStr)
                    conn = (parsedUrl.openConnection() as HttpURLConnection).apply {
                        requestMethod = if (method.isBlank()) "GET" else method.uppercase()
                        instanceFollowRedirects = true
                        connectTimeout = 20000
                        readTimeout = 45000
                        useCaches = false
                    }

                    if (headersJson.isNotBlank()) {
                        try {
                            val hObj = JSONObject(headersJson)
                            val keys = hObj.keys()
                            while (keys.hasNext()) {
                                val k = keys.next()
                                val v = hObj.optString(k, "")
                                if (k.isNotBlank() && v.isNotBlank()) {
                                    conn.setRequestProperty(k, v)
                                }
                            }
                        } catch (_: Exception) {
                            // ignore invalid header json
                        }
                    }

                    val upperMethod = conn.requestMethod
                    if ((upperMethod == "POST" || upperMethod == "PUT" || upperMethod == "PATCH") && bodyStr.isNotEmpty()) {
                        conn.doOutput = true
                        val bytes = bodyStr.toByteArray(StandardCharsets.UTF_8)
                        conn.outputStream.use { os ->
                            os.write(bytes)
                            os.flush()
                        }
                    }

                    val status = conn.responseCode
                    val stream = if (status in 200..299) conn.inputStream else (conn.errorStream ?: conn.inputStream)
                    val responseBody = stream?.bufferedReader(StandardCharsets.UTF_8)?.use { it.readText() } ?: ""

                    resultJson.put("ok", status in 200..299)
                    resultJson.put("status", status)
                    resultJson.put("body", responseBody)
                } catch (e: Exception) {
                    resultJson.put("ok", false)
                    resultJson.put("status", 0)
                    resultJson.put("body", "")
                    resultJson.put("error", e.message ?: "Native HTTP error")
                } finally {
                    try {
                        conn?.disconnect()
                    } catch (_: Exception) {
                    }
                }

                val payloadLiteral = JSONObject.quote(resultJson.toString())
                val idLiteral = JSONObject.quote(requestId)
                runOnUiThread {
                    if (::webView.isInitialized) {
                        webView.evaluateJavascript(
                            "window.__smtNativeHttpResolve && window.__smtNativeHttpResolve($idLiteral, $payloadLiteral);",
                            null
                        )
                    }
                }
            }
        }

        @JavascriptInterface
        fun saveBase64File(filename: String, mimeType: String, base64Data: String): String {
            val out = JSONObject()
            return try {
                val safeName = filename
                    .replace(Regex("[\\\\/:*?\"<>|]+"), "_")
                    .trim()
                    .ifEmpty { "SmartMedical_${System.currentTimeMillis()}.bin" }
                val pureBase64 = if (base64Data.contains(",")) base64Data.substringAfter(",") else base64Data
                val bytes = Base64.decode(pureBase64.trim(), Base64.DEFAULT)
                val cleanMime = mimeType.ifBlank { "application/octet-stream" }

                if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.Q) {
                    val values = ContentValues().apply {
                        put(MediaStore.MediaColumns.DISPLAY_NAME, safeName)
                        put(MediaStore.MediaColumns.MIME_TYPE, cleanMime)
                        put(MediaStore.MediaColumns.RELATIVE_PATH, Environment.DIRECTORY_DOWNLOADS)
                        put(MediaStore.MediaColumns.IS_PENDING, 1)
                    }
                    val resolver = contentResolver
                    val uri = resolver.insert(MediaStore.Downloads.EXTERNAL_CONTENT_URI, values)
                        ?: throw IllegalStateException("MediaStore URI failed")
                    resolver.openOutputStream(uri)?.use { stream ->
                        stream.write(bytes)
                        stream.flush()
                    } ?: throw IllegalStateException("Cannot open output stream")
                    values.clear()
                    values.put(MediaStore.MediaColumns.IS_PENDING, 0)
                    resolver.update(uri, values, null, null)
                } else {
                    @Suppress("DEPRECATION")
                    val downloadsDir = Environment.getExternalStoragePublicDirectory(Environment.DIRECTORY_DOWNLOADS)
                    if (!downloadsDir.exists()) downloadsDir.mkdirs()
                    val destFile = File(downloadsDir, safeName)
                    FileOutputStream(destFile).use { fos ->
                        fos.write(bytes)
                        fos.flush()
                    }
                    MediaScannerConnection.scanFile(this@WebViewActivity, arrayOf(destFile.absolutePath), arrayOf(cleanMime), null)
                }

                runOnUiThread {
                    Toast.makeText(
                        this@WebViewActivity,
                        "تم حفظ الملف في التنزيلات: $safeName",
                        Toast.LENGTH_LONG
                    ).show()
                }
                out.put("ok", true)
                out.put("savedPath", "Downloads/$safeName")
                out.toString()
            } catch (e: Exception) {
                out.put("ok", false)
                out.put("error", e.message ?: "File save failed")
                out.toString()
            }
        }

        @JavascriptInterface
        fun getDeviceSpecsJson(): String {
            return try {
                val app = application as? SmartMedicalApp
                val specs = app?.deviceCapabilityManager?.detectSpecs()
                JSONObject().apply {
                    put("tier", specs?.tier?.name ?: "TIER_2_MID")
                    put("totalRamMb", specs?.totalRamMb ?: 4096L)
                    put("availableRamMb", specs?.availableRamMb ?: 1024L)
                    put("cpuCores", specs?.cpuCores ?: 4)
                    put("primaryAbi", specs?.primaryAbi ?: "arm64-v8a")
                    put("performanceMode", specs?.performanceMode?.name ?: "BALANCED")
                    put("maxBatchPages", specs?.maxBatchPages ?: 6)
                    put("ocrDownscaleFactor", specs?.ocrDownscaleFactor?.toDouble() ?: 0.85)
                    put("enableGpuAcceleration", specs?.enableGpuAcceleration ?: true)
                    put("cacheBudgetMb", specs?.cacheBudgetMb ?: 96)
                }.toString()
            } catch (_: Exception) {
                "{}"
            }
        }
    }

    @SuppressLint("SetJavaScriptEnabled")
    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        webView = WebView(this)
        setContentView(webView)
        requestRuntimePermissions()

        // Clear stale WebView disk/cache whenever APK upgrades to prevent version mismatches
        try {
            val prefs = getSharedPreferences(PREFS_VAULT_NAME, Context.MODE_PRIVATE)
            val pInfo = packageManager.getPackageInfo(packageName, 0)
            val currentVerCode = if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.P) {
                pInfo.longVersionCode
            } else {
                @Suppress("DEPRECATION")
                pInfo.versionCode.toLong()
            }
            val lastVerCode = prefs.getLong(PREFS_VERSION_KEY, -1L)
            if (lastVerCode != currentVerCode) {
                webView.clearCache(true)
                prefs.edit().putLong(PREFS_VERSION_KEY, currentVerCode).apply()
            }
        } catch (_: Exception) {
            // ignore cache clear check errors
        }

        CookieManager.getInstance().setAcceptCookie(true)
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.LOLLIPOP) {
            CookieManager.getInstance().setAcceptThirdPartyCookies(webView, true)
        }

        val settings = webView.settings
        settings.javaScriptEnabled = true
        settings.domStorageEnabled = true
        settings.databaseEnabled = true
        settings.allowFileAccess = true
        settings.allowContentAccess = true
        settings.javaScriptCanOpenWindowsAutomatically = true
        settings.setSupportMultipleWindows(false)
        settings.mixedContentMode = WebSettings.MIXED_CONTENT_COMPATIBILITY_MODE
        @Suppress("DEPRECATION")
        settings.allowFileAccessFromFileURLs = true
        @Suppress("DEPRECATION")
        settings.allowUniversalAccessFromFileURLs = true
        settings.mediaPlaybackRequiresUserGesture = false
        settings.cacheMode = WebSettings.LOAD_DEFAULT

        webView.addJavascriptInterface(AndroidNativeBridge(), "AndroidNative")

        webView.setDownloadListener { url, _, contentDisposition, mimeType, _ ->
            try {
                if (url.startsWith("data:", ignoreCase = true)) {
                    val base64Part = url.substringAfter(",")
                    val guessedName = URLUtil.guessFileName(url, contentDisposition, mimeType)
                    AndroidNativeBridge().saveBase64File(guessedName, mimeType ?: "application/octet-stream", base64Part)
                } else if (url.startsWith("http://") || url.startsWith("https://")) {
                    startActivity(Intent(Intent.ACTION_VIEW, Uri.parse(url)))
                }
            } catch (_: Exception) {
                // ignore download dispatch failure
            }
        }

        webView.webViewClient = object : WebViewClient() {
            override fun onPageStarted(view: WebView?, url: String?, favicon: Bitmap?) {
                super.onPageStarted(view, url, favicon)
                view?.evaluateJavascript(
                    "window.__ANDROID_APK_MODE__ = true; window.__ANDROID_NATIVE_HTTP__ = true;",
                    null
                )
            }

            override fun shouldOverrideUrlLoading(view: WebView?, request: WebResourceRequest?): Boolean {
                val uri = request?.url ?: return false
                val scheme = uri.scheme?.lowercase() ?: ""
                val host = uri.host?.lowercase() ?: ""

                if (host == LOCAL_ORIGIN_HOST) {
                    return false
                }

                if (scheme == "http" || scheme == "https") {
                    try {
                        startActivity(Intent(Intent.ACTION_VIEW, uri))
                    } catch (_: Exception) {
                        // ignore if no browser found
                    }
                    return true
                }

                if (scheme == "mailto" || scheme == "tel" || scheme == "tg" || scheme == "whatsapp") {
                    try {
                        startActivity(Intent(Intent.ACTION_VIEW, uri))
                    } catch (_: Exception) {
                        // ignore
                    }
                    return true
                }

                return false
            }

            override fun shouldInterceptRequest(view: WebView?, request: WebResourceRequest?): WebResourceResponse? {
                val uri = request?.url ?: return super.shouldInterceptRequest(view, request)
                if (uri.host != LOCAL_ORIGIN_HOST) {
                    return super.shouldInterceptRequest(view, request)
                }

                val rawPath = uri.path ?: "/"
                if (rawPath.startsWith("/api/")) {
                    return super.shouldInterceptRequest(view, request)
                }

                val cleanPath = rawPath.substringBefore('?').substringBefore('#')
                val candidates = mutableListOf<String>()
                when {
                    cleanPath == "/" || cleanPath == "/index.html" -> candidates.add("www/index.html")
                    cleanPath.startsWith("/tessdata/") -> {
                        candidates.add(cleanPath.removePrefix("/"))
                        candidates.add("www$cleanPath")
                    }
                    else -> {
                        candidates.add("www$cleanPath")
                        if (!cleanPath.contains('.')) {
                            candidates.add("www/index.html")
                        }
                    }
                }

                for (assetPath in candidates) {
                    try {
                        val stream = assets.open(assetPath)
                        val mime = guessMimeType(assetPath)
                        return WebResourceResponse(mime, "UTF-8", stream)
                    } catch (_: Exception) {
                        // Try next candidate
                    }
                }
                return super.shouldInterceptRequest(view, request)
            }
        }

        webView.webChromeClient = object : WebChromeClient() {
            override fun onPermissionRequest(request: PermissionRequest?) {
                request?.grant(request.resources)
            }

            override fun onShowFileChooser(
                webView: WebView?,
                filePathCallback: ValueCallback<Array<Uri>>?,
                fileChooserParams: FileChooserParams?
            ): Boolean {
                this@WebViewActivity.filePathCallback?.onReceiveValue(null)
                this@WebViewActivity.filePathCallback = filePathCallback
                return try {
                    val intent = fileChooserParams?.createIntent() ?: Intent(Intent.ACTION_GET_CONTENT).apply {
                        addCategory(Intent.CATEGORY_OPENABLE)
                        type = "*/*"
                    }
                    fileChooserLauncher.launch(intent)
                    true
                } catch (_: Exception) {
                    this@WebViewActivity.filePathCallback = null
                    false
                }
            }
        }

        val hasBundledWeb = try {
            assets.open("www/index.html").close()
            true
        } catch (_: Exception) {
            false
        }

        if (hasBundledWeb) {
            webView.loadUrl("https://$LOCAL_ORIGIN_HOST/index.html")
        } else {
            webView.loadUrl("about:blank")
        }
    }

    override fun onDestroy() {
        try {
            httpExecutor.shutdownNow()
        } catch (_: Exception) {
        }
        super.onDestroy()
    }

    private fun guessMimeType(path: String): String {
        val lower = path.lowercase()
        return when {
            lower.endsWith(".js") || lower.endsWith(".mjs") -> "application/javascript"
            lower.endsWith(".css") -> "text/css"
            lower.endsWith(".html") -> "text/html"
            lower.endsWith(".json") || lower.endsWith(".webmanifest") -> "application/json"
            lower.endsWith(".wasm") -> "application/wasm"
            lower.endsWith(".png") -> "image/png"
            lower.endsWith(".jpg") || lower.endsWith(".jpeg") -> "image/jpeg"
            lower.endsWith(".webp") -> "image/webp"
            lower.endsWith(".svg") -> "image/svg+xml"
            lower.endsWith(".woff2") -> "font/woff2"
            lower.endsWith(".woff") -> "font/woff"
            lower.endsWith(".ico") -> "image/x-icon"
            else -> "application/octet-stream"
        }
    }

    private fun requestRuntimePermissions() {
        val perms = mutableListOf(Manifest.permission.CAMERA)
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.TIRAMISU) {
            perms.add(Manifest.permission.READ_MEDIA_IMAGES)
        } else {
            perms.add(Manifest.permission.READ_EXTERNAL_STORAGE)
        }
        val missing = perms.filter {
            ContextCompat.checkSelfPermission(this, it) != PackageManager.PERMISSION_GRANTED
        }
        if (missing.isNotEmpty()) {
            ActivityCompat.requestPermissions(this, missing.toTypedArray(), 101)
        }
    }

    @Deprecated("Deprecated in Java")
    override fun onBackPressed() {
        if (::webView.isInitialized && webView.canGoBack()) {
            webView.goBack()
        } else {
            @Suppress("DEPRECATION")
            super.onBackPressed()
        }
    }
}

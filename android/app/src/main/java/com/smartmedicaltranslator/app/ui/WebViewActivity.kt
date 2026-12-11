package com.smartmedicaltranslator.app.ui

import android.Manifest
import android.annotation.SuppressLint
import android.app.Activity
import android.content.Context
import android.content.Intent
import android.content.pm.PackageManager
import android.graphics.Bitmap
import android.net.ConnectivityManager
import android.net.NetworkCapabilities
import android.net.Uri
import android.os.Build
import android.os.Bundle
import android.webkit.CookieManager
import android.webkit.JavascriptInterface
import android.webkit.PermissionRequest
import android.webkit.ValueCallback
import android.webkit.WebChromeClient
import android.webkit.WebResourceRequest
import android.webkit.WebResourceResponse
import android.webkit.WebSettings
import android.webkit.WebView
import android.webkit.WebViewClient
import androidx.activity.ComponentActivity
import androidx.activity.result.contract.ActivityResultContracts
import androidx.core.app.ActivityCompat
import androidx.core.content.ContextCompat
import com.smartmedicaltranslator.app.SmartMedicalApp
import org.json.JSONObject

/**
 * Hybrid Offline-First Activity for Smart Medical Translator.
 * Loads bundled React + PDF + Tesseract assets locally from assets/www & assets/tessdata,
 * enables full HTTPS internet access for Gemini/OpenAI/GitHub directly from the device,
 * and persists personal API keys reliably in Android SharedPreferences.
 */
class WebViewActivity : ComponentActivity() {

    companion object {
        const val LOCAL_ORIGIN_HOST = "appassets.androidplatform.net"
        const val PREFS_VAULT_NAME = "smt_secure_vault"
        const val PREFS_VAULT_KEY = "local_ai_vault_json"
    }

    private lateinit var webView: WebView
    private var filePathCallback: ValueCallback<Array<Uri>>? = null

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
        fun getAppVersion(): String = "2.0.0"

        @JavascriptInterface
        fun isNetworkAvailable(): Boolean {
            return try {
                val cm = getSystemService(Context.CONNECTIVITY_SERVICE) as? ConnectivityManager
                    ?: return true
                if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.M) {
                    val net = cm.activeNetwork ?: return false
                    val caps = cm.getNetworkCapabilities(net) ?: return false
                    caps.hasCapability(NetworkCapabilities.NET_CAPABILITY_INTERNET)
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

        webView.webViewClient = object : WebViewClient() {
            override fun onPageStarted(view: WebView?, url: String?, favicon: Bitmap?) {
                super.onPageStarted(view, url, favicon)
                view?.evaluateJavascript(
                    "window.__ANDROID_APK_MODE__ = true;",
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

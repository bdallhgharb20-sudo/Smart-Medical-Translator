package com.smartmedicaltranslator.app.ui

import android.Manifest
import android.annotation.SuppressLint
import android.app.Activity
import android.content.Intent
import android.content.pm.PackageManager
import android.graphics.Bitmap
import android.net.Uri
import android.os.Build
import android.os.Bundle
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
 * routes /api/ cloud AI endpoints to the deployed backend, and exposes DeviceCapabilityManager specs.
 */
class WebViewActivity : ComponentActivity() {

    companion object {
        const val LOCAL_ORIGIN_HOST = "appassets.androidplatform.net"
        const val CLOUD_API_BASE_URL = "https://ais-pre-bsoxagyvmghkvdlaoadhu6-935023999576.europe-west2.run.app"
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
        fun getApiBaseUrl(): String = CLOUD_API_BASE_URL

        @JavascriptInterface
        fun getAppVersion(): String = "2.0.0"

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

        val settings = webView.settings
        settings.javaScriptEnabled = true
        settings.domStorageEnabled = true
        settings.databaseEnabled = true
        settings.allowFileAccess = true
        settings.allowContentAccess = true
        settings.javaScriptCanOpenWindowsAutomatically = true
        settings.setSupportMultipleWindows(false)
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
                    "window.__ANDROID_API_BASE__ = '$CLOUD_API_BASE_URL';",
                    null
                )
            }

            override fun shouldOverrideUrlLoading(view: WebView?, request: WebResourceRequest?): Boolean {
                val uri = request?.url ?: return false
                val host = uri.host ?: return false
                if (host == LOCAL_ORIGIN_HOST || host.endsWith(".firebaseapp.com") || host.endsWith("google.com")) {
                    // External doc/API-key links open in external browser; OAuth / app stays inside or system browser
                    if (host == "aistudio.google.com" || host == "platform.openai.com" || host == "console.cloud.google.com") {
                        startActivity(Intent(Intent.ACTION_VIEW, uri))
                        return true
                    }
                    return false
                }
                if (uri.scheme == "http" || uri.scheme == "https") {
                    if (!host.endsWith(".run.app")) {
                        startActivity(Intent(Intent.ACTION_VIEW, uri))
                        return true
                    }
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
                    // Never intercept /api/* requests with static asset loader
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
                        // SPA route fallback when extensionless path is requested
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
            webView.loadUrl(CLOUD_API_BASE_URL)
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

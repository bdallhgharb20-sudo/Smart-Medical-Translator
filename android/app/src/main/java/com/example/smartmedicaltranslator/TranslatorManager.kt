package com.example.smartmedicaltranslator

import com.google.mlkit.common.model.DownloadConditions
import com.google.mlkit.nl.translate.TranslateLanguage
import com.google.mlkit.nl.translate.Translation
import com.google.mlkit.nl.translate.TranslatorOptions
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.tasks.await
import kotlinx.coroutines.withContext
import org.json.JSONObject
import java.io.BufferedReader
import java.io.InputStreamReader
import java.io.OutputStreamWriter
import java.net.HttpURLConnection
import java.net.URL

class TranslatorManager(
    private val apiBaseUrl: String = "https://ais-dev-ncrb26un7dvir4o6xdy2cs-156389806145.europe-west2.run.app"
) {

    // إعداد المترجم المحلي (Offline)
    private val offlineOptions = TranslatorOptions.Builder()
        .setSourceLanguage(TranslateLanguage.ENGLISH)
        .setTargetLanguage(TranslateLanguage.ARABIC)
        .build()
    private val offlineTranslator = Translation.getClient(offlineOptions)

    // حالة التطبيق (يتم تغييرها من زر في واجهة المستخدم)
    var isOnlineMode = false 

    // دالة لتنزيل حزمة اللغة العربية للعمل أوفلاين
    suspend fun downloadOfflineModel(): Boolean {
        val conditions = DownloadConditions.Builder().requireWifi().build()
        return try {
            offlineTranslator.downloadModelIfNeeded(conditions).await()
            true
        } catch (e: Exception) {
            try {
                val anyNet = DownloadConditions.Builder().build()
                offlineTranslator.downloadModelIfNeeded(anyNet).await()
                true
            } catch (e2: Exception) {
                false
            }
        }
    }

    // الدالة الأساسية لترجمة كلمة واحدة (تدعم الأونلاين والأوفلاين)
    suspend fun translateWord(word: String): String {
        if (word.isBlank()) return ""

        return try {
            if (isOnlineMode) {
                // الاتصال بـ API الفعلي عبر الإنترنت مع الرجوع للأوفلاين تلقائياً إذا فشل الاتصال
                val onlineResult = translateOnlineAPI(word) 
                if (onlineResult.isNotBlank() && !onlineResult.startsWith("خطأ")) {
                    onlineResult
                } else {
                    offlineTranslator.translate(word).await()
                }
            } else {
                // الترجمة المجانية بدون إنترنت عبر ML Kit
                offlineTranslator.translate(word).await()
            }
        } catch (e: Exception) {
            try {
                offlineTranslator.translate(word).await()
            } catch (ex: Exception) {
                word
            }
        }
    }

    // الدالة الفعلية للترجمة عبر الإنترنت
    private suspend fun translateOnlineAPI(word: String): String = withContext(Dispatchers.IO) {
        try {
            val url = URL("$apiBaseUrl/api/ai/process")
            val conn = url.openConnection() as HttpURLConnection
            conn.requestMethod = "POST"
            conn.setRequestProperty("Content-Type", "application/json; charset=UTF-8")
            conn.connectTimeout = 6000
            conn.readTimeout = 6000
            conn.doOutput = true

            val payload = JSONObject().apply {
                put("action", "translate")
                put("text", word)
                put("options", JSONObject().apply {
                    put("sourceLang", "en")
                    put("targetLang", "ar")
                    put("style", "medical")
                })
            }

            OutputStreamWriter(conn.outputStream, "UTF-8").use { it.write(payload.toString()) }

            if (conn.responseCode == HttpURLConnection.HTTP_OK) {
                val responseText = BufferedReader(InputStreamReader(conn.inputStream, "UTF-8")).use { it.readText() }
                val json = JSONObject(responseText)
                if (json.optBoolean("success", false)) {
                    val data = json.optJSONObject("data")
                    return@withContext data?.optString("translation") ?: ""
                }
            }
            ""
        } catch (e: Exception) {
            ""
        }
    }

    fun close() {
        offlineTranslator.close()
    }
}

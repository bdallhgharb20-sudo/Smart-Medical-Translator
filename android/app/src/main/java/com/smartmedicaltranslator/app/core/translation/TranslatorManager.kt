package com.smartmedicaltranslator.app.core.translation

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

/**
 * مدير الترجمة الموحد (Offline ML Kit + Online AI API)
 * يدعم الترجمة الفورية عبر الذكاء الاصطناعي عند الاتصال،
 * أو الترجمة المجانية دون إنترنت بنسبة 100% عبر نماذج Google ML Kit المحلية.
 */
class TranslatorManager(
    private val apiBaseUrl: String = "https://ais-dev-ncrb26un7dvir4o6xdy2cs-156389806145.europe-west2.run.app"
) {

    // إعداد المترجم المحلي (Offline) من مكتبة Google ML Kit
    private val offlineOptions = TranslatorOptions.Builder()
        .setSourceLanguage(TranslateLanguage.ENGLISH)
        .setTargetLanguage(TranslateLanguage.ARABIC)
        .build()
    private val offlineTranslator = Translation.getClient(offlineOptions)

    // حالة التطبيق (يتم تغييرها من زر في واجهة المستخدم: أوفلاين أو أونلاين)
    var isOnlineMode: Boolean = false

    // مفتاح API اختياري للذكاء الاصطناعي (Gemini أو OpenAI)
    var customApiKey: String? = null
    var aiProvider: String = "gemini"

    /**
     * دالة لتنزيل حزمة اللغة العربية للعمل أوفلاين دون إنترنت
     * تتطلب الاتصال مرة واحدة لتنزيل النموذج بحجم ~30MB
     */
    suspend fun downloadOfflineModel(): Boolean {
        val conditions = DownloadConditions.Builder()
            .requireWifi()
            .build()
        return try {
            offlineTranslator.downloadModelIfNeeded(conditions).await()
            true
        } catch (e: Exception) {
            // في حال عدم توفر الواي فاي، محاولة التنزيل بأي اتصال
            try {
                val anyNetworkConditions = DownloadConditions.Builder().build()
                offlineTranslator.downloadModelIfNeeded(anyNetworkConditions).await()
                true
            } catch (e2: Exception) {
                e2.printStackTrace()
                false
            }
        }
    }

    /**
     * الدالة الأساسية لترجمة كلمة واحدة أو مصطلح طبي (تدعم الأونلاين والأوفلاين)
     */
    suspend fun translateWord(word: String): String {
        if (word.isBlank()) return ""

        return try {
            if (isOnlineMode) {
                // الاتصال بـ API عبر الإنترنت مع الرجوع التلقائي للأوفلاين في حال حدوث أي خطأ
                val onlineResult = translateOnlineAPI(word)
                if (onlineResult.isNotBlank() && !onlineResult.startsWith("خطأ")) {
                    onlineResult
                } else {
                    // رجوع تلقائي للترجمة المحلية دون إيقاف التطبيق
                    offlineTranslator.translate(word).await()
                }
            } else {
                // الترجمة المجانية بدون إنترنت عبر Google ML Kit
                offlineTranslator.translate(word).await()
            }
        } catch (e: Exception) {
            try {
                // محاولة أخيرة عبر المترجم المحلي كـ Fallback
                offlineTranslator.translate(word).await()
            } catch (fallbackEx: Exception) {
                word // إعادة الكلمة الأصلية بدلاً من التعليق
            }
        }
    }

    /**
     * ترجمة جملة أو نص طبي كامل
     */
    suspend fun translateText(text: String): String {
        return translateWord(text)
    }

    /**
     * تنفيذ طلب HTTP فعلي إلى خادم الترجمة والذكاء الاصطناعي
     */
    private suspend fun translateOnlineAPI(word: String): String = withContext(Dispatchers.IO) {
        try {
            val url = URL("$apiBaseUrl/api/ai/process")
            val conn = url.openConnection() as HttpURLConnection
            conn.requestMethod = "POST"
            conn.setRequestProperty("Content-Type", "application/json; charset=UTF-8")
            conn.setRequestProperty("Accept", "application/json")
            conn.connectTimeout = 8000
            conn.readTimeout = 8000
            conn.doOutput = true

            if (!customApiKey.isNullOrBlank()) {
                conn.setRequestProperty("x-api-key", customApiKey)
                conn.setRequestProperty("x-ai-provider", aiProvider)
            }

            val payload = JSONObject().apply {
                put("action", "translate")
                put("text", word)
                put("options", JSONObject().apply {
                    put("sourceLang", "en")
                    put("targetLang", "ar")
                    put("style", "medical")
                })
            }

            OutputStreamWriter(conn.outputStream, "UTF-8").use { writer ->
                writer.write(payload.toString())
                writer.flush()
            }

            val responseCode = conn.responseCode
            if (responseCode == HttpURLConnection.HTTP_OK) {
                val responseText = BufferedReader(InputStreamReader(conn.inputStream, "UTF-8")).use { reader ->
                    reader.readText()
                }
                val json = JSONObject(responseText)
                if (json.optBoolean("success", false)) {
                    val data = json.optJSONObject("data")
                    return@withContext data?.optString("translation") ?: ""
                }
            }
            ""
        } catch (e: Exception) {
            e.printStackTrace()
            ""
        }
    }

    /**
     * إغلاق الموارد عند تدمير الكائن
     */
    fun close() {
        try {
            offlineTranslator.close()
        } catch (e: Exception) {
            e.printStackTrace()
        }
    }
}

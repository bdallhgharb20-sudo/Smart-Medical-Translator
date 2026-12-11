package com.smartmedicaltranslator.app.core.translation

import android.content.Context
import com.google.mlkit.common.model.DownloadConditions
import com.google.mlkit.nl.translate.TranslateLanguage
import com.google.mlkit.nl.translate.Translation
import com.google.mlkit.nl.translate.Translator
import com.google.mlkit.nl.translate.TranslatorOptions
import kotlinx.coroutines.tasks.await
import java.io.File
import java.io.InputStream
import com.itextpdf.kernel.pdf.PdfDocument
import com.itextpdf.kernel.pdf.PdfReader
import com.itextpdf.kernel.pdf.canvas.parser.PdfTextExtractor

/**
 * ML Kit Translate & iText 7 Offline Translation and Document Service
 * خدمة الترجمة دون إنترنت ومسح مستندات PDF لمشروع Android
 */
class OfflineTranslationService(private val context: Context) {

    private var englishArabicTranslator: Translator? = null
    private var isModelDownloaded = false

    init {
        val options = TranslatorOptions.Builder()
            .setSourceLanguage(TranslateLanguage.ENGLISH)
            .setTargetLanguage(TranslateLanguage.ARABIC)
            .build()
        englishArabicTranslator = Translation.getClient(options)
    }

    /**
     * Ensures ML Kit offline language model is downloaded (requires one-time WiFi/data download)
     */
    suspend fun prepareModel(): Boolean {
        return try {
            val conditions = DownloadConditions.Builder()
                .requireWifi()
                .build()
            englishArabicTranslator?.downloadModelIfNeeded(conditions)?.await()
            isModelDownloaded = true
            true
        } catch (e: Exception) {
            e.printStackTrace()
            false
        }
    }

    /**
     * Translates English text to Arabic completely offline
     */
    suspend fun translateText(text: String): String {
        return try {
            englishArabicTranslator?.translate(text)?.await() ?: text
        } catch (e: Exception) {
            e.printStackTrace()
            text
        }
    }

    /**
     * Extracts text from PDF page using iText 7 Core
     */
    fun extractTextFromPdf(inputStream: InputStream, pageNumber: Int = 1): String {
        return try {
            val reader = PdfReader(inputStream)
            val pdfDoc = PdfDocument(reader)
            val numPages = pdfDoc.numberOfPages
            if (pageNumber in 1..numPages) {
                val page = pdfDoc.getPage(pageNumber)
                PdfTextExtractor.getTextFromPage(page)
            } else {
                ""
            }
        } catch (e: Exception) {
            e.printStackTrace()
            "Error extracting PDF text: ${e.message}"
        }
    }

    fun close() {
        englishArabicTranslator?.close()
    }
}

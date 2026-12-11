package com.smartmedicaltranslator.app.data.local

import androidx.room.Entity
import androidx.room.Index
import androidx.room.PrimaryKey

@Entity(
    tableName = "translation_history",
    indices = [
        Index(value = ["timestamp"]),
        Index(value = ["isBookmarked"])
    ]
)
data class TranslationHistoryEntity(
    @PrimaryKey(autoGenerate = true) val id: Long = 0L,
    val sourceText: String,
    val translatedText: String,
    val sourceLanguage: String = "en",
    val targetLanguage: String = "ar",
    val mode: String = "offline_dictionary", // "offline_dictionary" | "ml_kit" | "ocr_image" | "ai_cloud"
    val providerUsed: String = "offline",
    val timestamp: Long = System.currentTimeMillis(),
    val isBookmarked: Boolean = false
)

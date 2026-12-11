package com.smartmedicaltranslator.app.data.local

import androidx.room.Entity
import androidx.room.Index
import androidx.room.PrimaryKey

@Entity(
    tableName = "saved_files",
    indices = [
        Index(value = ["fileType"]),
        Index(value = ["updatedAt"]),
        Index(value = ["isPinned"])
    ]
)
data class SavedFileEntity(
    @PrimaryKey val id: String,
    val title: String,
    val fileType: String, // "pdf" | "docx" | "image" | "text"
    val localUri: String,
    val category: String = "عام",
    val totalPages: Int = 1,
    val processedPages: Int = 0,
    val extractedText: String? = null,
    val translatedSummary: String? = null,
    val fileSizeBytes: Long = 0L,
    val progressPercent: Int = 0,
    val isPinned: Boolean = false,
    val createdAt: Long = System.currentTimeMillis(),
    val updatedAt: Long = System.currentTimeMillis()
)

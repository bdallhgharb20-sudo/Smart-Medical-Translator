package com.smartmedicaltranslator.app.data.local

import androidx.room.Entity
import androidx.room.PrimaryKey

@Entity(tableName = "medical_categories")
data class MedicalCategoryEntity(
    @PrimaryKey val id: String,
    val nameEn: String,
    val nameAr: String,
    val descriptionAr: String,
    val termCount: Int = 0,
    val sizeMb: Float = 0f,
    val isDownloaded: Boolean = false,
    val isEnabled: Boolean = false,
    val version: Int = 1,
    val updatedAt: Long = System.currentTimeMillis()
)

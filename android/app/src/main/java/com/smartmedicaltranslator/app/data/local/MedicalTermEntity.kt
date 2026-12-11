package com.smartmedicaltranslator.app.data.local

import androidx.room.Entity
import androidx.room.Index
import androidx.room.PrimaryKey

@Entity(
    tableName = "medical_terms",
    indices = [
        Index(value = ["english"]),
        Index(value = ["arabic"]),
        Index(value = ["domain"]),
        Index(value = ["isFavorite"])
    ]
)
data class MedicalTermEntity(
    @PrimaryKey val id: String,
    val english: String,
    val arabic: String,
    val definition: String,
    val domain: String,
    val abbreviations: String? = null,
    val synonyms: String? = null,
    val phonetic: String? = null,
    val isFavorite: Boolean = false,
    val updatedAt: Long = System.currentTimeMillis()
)

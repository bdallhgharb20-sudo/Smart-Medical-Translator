package com.smartmedicaltranslator.app.data.local

import androidx.room.*
import kotlinx.coroutines.flow.Flow

@Dao
interface MedicalCategoryDao {
    @Query("SELECT * FROM medical_categories ORDER BY nameEn ASC")
    fun getAllCategories(): Flow<List<MedicalCategoryEntity>>

    @Query("SELECT * FROM medical_categories WHERE isDownloaded = 1 AND isEnabled = 1 ORDER BY nameEn ASC")
    fun getActiveCategories(): Flow<List<MedicalCategoryEntity>>

    @Query("SELECT * FROM medical_categories WHERE id = :categoryId LIMIT 1")
    suspend fun getCategoryById(categoryId: String): MedicalCategoryEntity?

    @Insert(onConflict = OnConflictStrategy.REPLACE)
    suspend fun insertAll(categories: List<MedicalCategoryEntity>)

    @Update
    suspend fun updateCategory(category: MedicalCategoryEntity)

    @Query(
        """
        UPDATE medical_categories
        SET isDownloaded = :isDownloaded, isEnabled = :isEnabled, updatedAt = :updatedAt
        WHERE id = :categoryId
        """
    )
    suspend fun updateDownloadState(
        categoryId: String,
        isDownloaded: Boolean,
        isEnabled: Boolean,
        updatedAt: Long = System.currentTimeMillis()
    )

    @Query("SELECT COUNT(*) FROM medical_categories")
    suspend fun getCategoriesCount(): Int
}

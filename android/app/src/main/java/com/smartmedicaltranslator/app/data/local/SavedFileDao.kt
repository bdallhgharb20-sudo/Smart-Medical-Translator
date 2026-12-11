package com.smartmedicaltranslator.app.data.local

import androidx.room.*
import kotlinx.coroutines.flow.Flow

@Dao
interface SavedFileDao {
    @Query("SELECT * FROM saved_files ORDER BY isPinned DESC, updatedAt DESC")
    fun getAllSavedFiles(): Flow<List<SavedFileEntity>>

    @Query("SELECT * FROM saved_files WHERE isPinned = 1 ORDER BY updatedAt DESC")
    fun getPinnedFiles(): Flow<List<SavedFileEntity>>

    @Query("SELECT * FROM saved_files WHERE fileType = :fileType ORDER BY updatedAt DESC")
    fun getFilesByType(fileType: String): Flow<List<SavedFileEntity>>

    @Query(
        """
        SELECT * FROM saved_files
        WHERE title LIKE '%' || :query || '%'
           OR category LIKE '%' || :query || '%'
           OR IFNULL(extractedText, '') LIKE '%' || :query || '%'
        ORDER BY updatedAt DESC
        """
    )
    fun searchFiles(query: String): Flow<List<SavedFileEntity>>

    @Query("SELECT * FROM saved_files WHERE id = :fileId LIMIT 1")
    suspend fun getFileById(fileId: String): SavedFileEntity?

    @Insert(onConflict = OnConflictStrategy.REPLACE)
    suspend fun upsertFile(file: SavedFileEntity)

    @Insert(onConflict = OnConflictStrategy.REPLACE)
    suspend fun upsertAll(files: List<SavedFileEntity>)

    @Query(
        """
        UPDATE saved_files
        SET processedPages = :processedPages,
            progressPercent = :progressPercent,
            extractedText = COALESCE(:extractedText, extractedText),
            translatedSummary = COALESCE(:translatedSummary, translatedSummary),
            updatedAt = :updatedAt
        WHERE id = :fileId
        """
    )
    suspend fun updateProcessingProgress(
        fileId: String,
        processedPages: Int,
        progressPercent: Int,
        extractedText: String? = null,
        translatedSummary: String? = null,
        updatedAt: Long = System.currentTimeMillis()
    )

    @Query("UPDATE saved_files SET isPinned = :isPinned, updatedAt = :updatedAt WHERE id = :fileId")
    suspend fun setPinned(fileId: String, isPinned: Boolean, updatedAt: Long = System.currentTimeMillis())

    @Query("DELETE FROM saved_files WHERE id = :fileId")
    suspend fun deleteFileById(fileId: String)

    @Query("SELECT COUNT(*) FROM saved_files")
    suspend fun getTotalFilesCount(): Int
}

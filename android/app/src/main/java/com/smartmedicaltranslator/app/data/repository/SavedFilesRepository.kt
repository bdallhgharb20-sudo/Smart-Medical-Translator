package com.smartmedicaltranslator.app.data.repository

import com.smartmedicaltranslator.app.data.local.SavedFileDao
import com.smartmedicaltranslator.app.data.local.SavedFileEntity
import kotlinx.coroutines.flow.Flow

class SavedFilesRepository(
    private val savedFileDao: SavedFileDao
) {
    val allSavedFiles: Flow<List<SavedFileEntity>> = savedFileDao.getAllSavedFiles()
    val pinnedFiles: Flow<List<SavedFileEntity>> = savedFileDao.getPinnedFiles()

    fun getFilesByType(fileType: String): Flow<List<SavedFileEntity>> =
        savedFileDao.getFilesByType(fileType)

    fun searchFiles(query: String): Flow<List<SavedFileEntity>> =
        if (query.isBlank()) savedFileDao.getAllSavedFiles() else savedFileDao.searchFiles(query.trim())

    suspend fun getFileById(fileId: String): SavedFileEntity? =
        savedFileDao.getFileById(fileId)

    suspend fun saveFile(file: SavedFileEntity) {
        val now = System.currentTimeMillis()
        savedFileDao.upsertFile(file.copy(updatedAt = now))
    }

    suspend fun updateFileProgress(
        fileId: String,
        processedPages: Int,
        totalPages: Int,
        extractedText: String? = null,
        translatedSummary: String? = null
    ) {
        val safeTotal = totalPages.coerceAtLeast(1)
        val pct = ((processedPages.toFloat() / safeTotal.toFloat()) * 100f).toInt().coerceIn(0, 100)
        savedFileDao.updateProcessingProgress(
            fileId = fileId,
            processedPages = processedPages,
            progressPercent = pct,
            extractedText = extractedText,
            translatedSummary = translatedSummary,
            updatedAt = System.currentTimeMillis()
        )
    }

    suspend fun togglePinned(fileId: String, isPinned: Boolean) {
        savedFileDao.setPinned(fileId, isPinned, System.currentTimeMillis())
    }

    suspend fun deleteFile(fileId: String) {
        savedFileDao.deleteFileById(fileId)
    }

    suspend fun getTotalFilesCount(): Int = savedFileDao.getTotalFilesCount()
}

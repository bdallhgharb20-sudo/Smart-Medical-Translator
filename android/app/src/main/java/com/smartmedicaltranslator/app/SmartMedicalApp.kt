package com.smartmedicaltranslator.app

import android.app.Application
import com.smartmedicaltranslator.app.core.device.DeviceCapabilityManager
import com.smartmedicaltranslator.app.data.local.AppDatabase
import com.smartmedicaltranslator.app.data.repository.MedicalDictionaryRepository
import com.smartmedicaltranslator.app.data.repository.SavedFilesRepository
import com.smartmedicaltranslator.app.workers.SyncWorker
import kotlinx.coroutines.CoroutineScope
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.SupervisorJob
import kotlinx.coroutines.launch

class SmartMedicalApp : Application() {
    private val applicationScope = CoroutineScope(SupervisorJob() + Dispatchers.IO)

    val database: AppDatabase by lazy { AppDatabase.getDatabase(this) }
    val deviceCapabilityManager: DeviceCapabilityManager by lazy { DeviceCapabilityManager(this) }

    val medicalDictionaryRepository: MedicalDictionaryRepository by lazy {
        MedicalDictionaryRepository(
            medicalTermDao = database.medicalTermDao(),
            medicalCategoryDao = database.medicalCategoryDao(),
            translationHistoryDao = database.translationHistoryDao()
        )
    }

    val savedFilesRepository: SavedFilesRepository by lazy {
        SavedFilesRepository(savedFileDao = database.savedFileDao())
    }

    override fun onCreate() {
        super.onCreate()

        // تهيئة قدرات الجهاز وتوليد إعدادات الأداء التلقائية فور التشغيل
        deviceCapabilityManager.refreshAndApplyAutoTuning()

        // تعبئة القاموس والتصنيفات الأساسية محلياً لضمان الجاهزية في وضع Offline
        applicationScope.launch {
            medicalDictionaryRepository.ensureOfflineSeedData()
        }

        // جدولة المزامنة الخلفية عند توفر الشبكة والشحن
        SyncWorker.schedulePeriodicSync(this)
    }
}

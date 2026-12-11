package com.smartmedicaltranslator.app.core.device

import android.app.ActivityManager
import android.content.Context
import android.os.Build
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.StateFlow
import kotlinx.coroutines.flow.asStateFlow

enum class DeviceTier {
    TIER_1_LOW,    // أجهزة اقتصادية: 2-3 GB RAM أو معالج ثنائي/رباعي محدود
    TIER_2_MID,    // أجهزة متوسطة: 4-6 GB RAM
    TIER_3_HIGH    // أجهزة رائدة: 8+ GB RAM ومعالج ثماني النواة
}

enum class PerformanceMode {
    POWER_SAVER,
    BALANCED,
    HIGH_PERFORMANCE
}

data class DeviceSpecs(
    val tier: DeviceTier,
    val totalRamMb: Long,
    val availableRamMb: Long,
    val isLowMemory: Boolean,
    val cpuCores: Int,
    val primaryAbi: String,
    val supportedAbis: List<String>,
    val is64Bit: Boolean,
    val socModel: String,
    val hardware: String,
    val androidApiLevel: Int,
    val androidVersionName: String,
    val deviceModel: String,
    val maxJvmHeapMb: Long,
    val performanceMode: PerformanceMode,
    val maxBatchPages: Int,
    val ocrDownscaleFactor: Float,
    val maxConcurrentThreads: Int,
    val enableGpuAcceleration: Boolean,
    val enableHighResPdfRender: Boolean,
    val cacheBudgetMb: Int,
    val batchDelayMs: Long
)

class DeviceCapabilityManager(private val context: Context) {

    private var userPreferredMode: PerformanceMode? = null
    private val _currentSpecs = MutableStateFlow(detectSpecs())
    val currentSpecs: StateFlow<DeviceSpecs> = _currentSpecs.asStateFlow()

    /**
     * يكتشف قدرات العتاد (الرام، أنوية المعالج، المعمارية، وإصدار النظام) ويضبط إعدادات الأداء تلقائياً.
     * إذا كان [mode] يساوي null يتم اختيار وضع الأداء الأنسب تلقائياً حسب طبقة الجهاز وحالة الذاكرة الحالية.
     */
    fun detectSpecs(mode: PerformanceMode? = userPreferredMode): DeviceSpecs {
        val actManager = context.getSystemService(Context.ACTIVITY_SERVICE) as? ActivityManager
        val memInfo = ActivityManager.MemoryInfo()
        actManager?.getMemoryInfo(memInfo)

        val totalRamMb = if (memInfo.totalMem > 0L) {
            memInfo.totalMem / (1024L * 1024L)
        } else {
            4096L
        }
        val availableRamMb = memInfo.availMem / (1024L * 1024L)
        val isLowRamHardware = actManager?.isLowRamDevice == true
        val isLowMemory = memInfo.lowMemory || isLowRamHardware || availableRamMb < 450L

        val cores = Runtime.getRuntime().availableProcessors().coerceAtLeast(1)
        val abis = Build.SUPPORTED_ABIS?.toList().orEmpty()
        val primaryAbi = abis.firstOrNull() ?: "armeabi-v7a"
        val is64Bit = abis.any { it.contains("64") }

        val socModel = if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.S) {
            Build.SOC_MODEL.takeIf { it.isNotBlank() && it != Build.UNKNOWN } ?: Build.HARDWARE
        } else {
            Build.HARDWARE
        }

        val maxHeapMb = Runtime.getRuntime().maxMemory() / (1024L * 1024L)
        val deviceModel = listOf(Build.MANUFACTURER, Build.MODEL)
            .filter { it.isNotBlank() }
            .joinToString(" ")
            .ifBlank { "Android Device" }

        return computeSpecs(
            totalRamMb = totalRamMb,
            availableRamMb = availableRamMb,
            isLowMemory = isLowMemory,
            cpuCores = cores,
            primaryAbi = primaryAbi,
            supportedAbis = abis,
            is64Bit = is64Bit,
            socModel = socModel,
            hardware = Build.HARDWARE ?: "unknown",
            androidApiLevel = Build.VERSION.SDK_INT,
            androidVersionName = Build.VERSION.RELEASE ?: "unknown",
            deviceModel = deviceModel,
            maxJvmHeapMb = maxHeapMb,
            requestedMode = mode
        )
    }

    /**
     * يعيد تقييم قدرات الجهاز والذاكرة المتاحة ويحدّث الحالة التفاعلية [currentSpecs].
     */
    fun refreshAndApplyAutoTuning(overrideMode: PerformanceMode? = userPreferredMode): DeviceSpecs {
        userPreferredMode = overrideMode
        val updated = detectSpecs(overrideMode)
        _currentSpecs.value = updated
        return updated
    }

    /**
     * يتحقق مما إذا كان يجب تقليص حجم دفعات OCR أو PDF مؤقتاً بسبب ضغط الذاكرة الفوري.
     */
    fun shouldThrottleMemory(): Boolean {
        val actManager = context.getSystemService(Context.ACTIVITY_SERVICE) as? ActivityManager ?: return false
        val memInfo = ActivityManager.MemoryInfo()
        actManager.getMemoryInfo(memInfo)
        val availMb = memInfo.availMem / (1024L * 1024L)
        return memInfo.lowMemory || availMb < 350L
    }

    companion object {
        fun recommendTier(
            totalRamMb: Long,
            cpuCores: Int,
            isLowMemory: Boolean = false
        ): DeviceTier {
            return when {
                isLowMemory && totalRamMb <= 3500L -> DeviceTier.TIER_1_LOW
                totalRamMb <= 3200L || cpuCores <= 2 -> DeviceTier.TIER_1_LOW
                totalRamMb >= 7500L && cpuCores >= 8 -> DeviceTier.TIER_3_HIGH
                else -> DeviceTier.TIER_2_MID
            }
        }

        fun recommendPerformanceMode(
            tier: DeviceTier,
            isLowMemory: Boolean,
            androidApiLevel: Int
        ): PerformanceMode {
            return when {
                isLowMemory || tier == DeviceTier.TIER_1_LOW -> PerformanceMode.POWER_SAVER
                tier == DeviceTier.TIER_3_HIGH && androidApiLevel >= Build.VERSION_CODES.Q -> PerformanceMode.HIGH_PERFORMANCE
                else -> PerformanceMode.BALANCED
            }
        }

        fun computeSpecs(
            totalRamMb: Long,
            availableRamMb: Long,
            isLowMemory: Boolean,
            cpuCores: Int,
            primaryAbi: String,
            supportedAbis: List<String>,
            is64Bit: Boolean,
            socModel: String,
            hardware: String,
            androidApiLevel: Int,
            androidVersionName: String,
            deviceModel: String,
            maxJvmHeapMb: Long,
            requestedMode: PerformanceMode? = null
        ): DeviceSpecs {
            val tier = recommendTier(totalRamMb, cpuCores, isLowMemory)
            val effectiveMode = requestedMode ?: recommendPerformanceMode(tier, isLowMemory, androidApiLevel)

            val maxPages = when {
                isLowMemory || tier == DeviceTier.TIER_1_LOW || effectiveMode == PerformanceMode.POWER_SAVER -> 2
                tier == DeviceTier.TIER_3_HIGH && effectiveMode == PerformanceMode.HIGH_PERFORMANCE -> 15
                effectiveMode == PerformanceMode.HIGH_PERFORMANCE -> 10
                else -> 6
            }

            val scale = when {
                effectiveMode == PerformanceMode.POWER_SAVER -> 0.60f
                tier == DeviceTier.TIER_1_LOW -> 0.65f
                tier == DeviceTier.TIER_2_MID -> 0.85f
                else -> 1.0f
            }

            val threads = when (effectiveMode) {
                PerformanceMode.POWER_SAVER -> 2
                PerformanceMode.BALANCED -> cpuCores.coerceIn(2, 4)
                PerformanceMode.HIGH_PERFORMANCE -> (cpuCores - 1).coerceIn(4, 6)
            }

            val gpuAcceleration = is64Bit &&
                tier != DeviceTier.TIER_1_LOW &&
                effectiveMode != PerformanceMode.POWER_SAVER &&
                androidApiLevel >= Build.VERSION_CODES.O

            val cacheBudgetMb = when (tier) {
                DeviceTier.TIER_1_LOW -> 32
                DeviceTier.TIER_2_MID -> 96
                DeviceTier.TIER_3_HIGH -> 256
            }

            val batchDelayMs = when (effectiveMode) {
                PerformanceMode.POWER_SAVER -> 250L
                PerformanceMode.BALANCED -> 100L
                PerformanceMode.HIGH_PERFORMANCE -> 0L
            }

            val highResPdf = tier != DeviceTier.TIER_1_LOW && effectiveMode != PerformanceMode.POWER_SAVER

            return DeviceSpecs(
                tier = tier,
                totalRamMb = totalRamMb,
                availableRamMb = availableRamMb,
                isLowMemory = isLowMemory,
                cpuCores = cpuCores,
                primaryAbi = primaryAbi,
                supportedAbis = supportedAbis,
                is64Bit = is64Bit,
                socModel = socModel,
                hardware = hardware,
                androidApiLevel = androidApiLevel,
                androidVersionName = androidVersionName,
                deviceModel = deviceModel,
                maxJvmHeapMb = maxJvmHeapMb,
                performanceMode = effectiveMode,
                maxBatchPages = maxPages,
                ocrDownscaleFactor = scale,
                maxConcurrentThreads = threads,
                enableGpuAcceleration = gpuAcceleration,
                enableHighResPdfRender = highResPdf,
                cacheBudgetMb = cacheBudgetMb,
                batchDelayMs = batchDelayMs
            )
        }
    }
}

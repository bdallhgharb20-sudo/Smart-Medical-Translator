import fs from 'fs';
import path from 'path';

const androidRoot = path.resolve('android');

function ensureDir(dirPath) {
  if (!fs.existsSync(dirPath)) {
    fs.mkdirSync(dirPath, { recursive: true });
  }
}

function writeFile(relPath, content) {
  const fullPath = path.join(androidRoot, relPath);
  ensureDir(path.dirname(fullPath));
  fs.writeFileSync(fullPath, content.trim() + '\n', 'utf8');
  console.log(`Created: ${relPath}`);
}

console.log('Generating complete native Android project in ./android ...');

// 1. settings.gradle.kts
writeFile('settings.gradle.kts', `
pluginManagement {
    repositories {
        google()
        mavenCentral()
        gradlePluginPortal()
    }
}
dependencyResolutionManagement {
    repositoriesMode.set(RepositoriesMode.FAIL_ON_PROJECT_REPOS)
    repositories {
        google()
        mavenCentral()
    }
}

rootProject.name = "SmartMedicalTranslator"
include(":app")
`);

// 2. build.gradle.kts (Project)
writeFile('build.gradle.kts', `
plugins {
    id("com.android.application") version "8.2.2" apply false
    id("org.jetbrains.kotlin.android") version "1.9.22" apply false
    id("org.jetbrains.kotlin.kapt") version "1.9.22" apply false
}
`);

// 3. app/build.gradle.kts
writeFile('app/build.gradle.kts', `
plugins {
    id("com.android.application")
    id("org.jetbrains.kotlin.android")
    id("org.jetbrains.kotlin.kapt")
}

android {
    namespace = "com.smartmedicaltranslator.app"
    compileSdk = 34

    defaultConfig {
        applicationId = "com.smartmedicaltranslator.app"
        minSdk = 24
        targetSdk = 34
        versionCode = 1
        versionName = "1.0.0"

        testInstrumentationRunner = "androidx.test.runner.AndroidJUnitRunner"
        vectorDrawables {
            useSupportLibrary = true
        }
    }

    buildTypes {
        release {
            isMinifyEnabled = false
            proguardFiles(
                getDefaultProguardFile("proguard-android-optimize.txt"),
                "proguard-rules.pro"
            )
        }
        debug {
            applicationIdSuffix = ".debug"
            isDebuggable = true
        }
    }

    compileOptions {
        sourceCompatibility = JavaVersion.VERSION_17
        targetCompatibility = JavaVersion.VERSION_17
    }
    kotlinOptions {
        jvmTarget = "17"
    }
    buildFeatures {
        compose = true
    }
    composeOptions {
        kotlinCompilerExtensionVersion = "1.5.8"
    }
    packaging {
        resources {
            excludes += "/META-INF/{AL2.0,LGPL2.1}"
        }
    }
}

dependencies {
    implementation("androidx.core:core-ktx:1.12.0")
    implementation("androidx.lifecycle:lifecycle-runtime-ktx:2.7.0")
    implementation("androidx.activity:activity-compose:1.8.2")
    implementation(platform("androidx.compose:compose-bom:2024.02.00"))
    implementation("androidx.compose.ui:ui")
    implementation("androidx.compose.ui:ui-graphics")
    implementation("androidx.compose.ui:ui-tooling-preview")
    implementation("androidx.compose.material3:material3")
    implementation("androidx.compose.material:material-icons-extended")
    implementation("androidx.navigation:navigation-compose:2.7.7")

    // Room Database
    implementation("androidx.room:room-runtime:2.6.1")
    implementation("androidx.room:room-ktx:2.6.1")
    kapt("androidx.room:room-compiler:2.6.1")

    // ML Kit Text Recognition
    implementation("com.google.mlkit:text-recognition:16.0.0")

    // Coroutines
    implementation("org.jetbrains.kotlinx:kotlinx-coroutines-android:1.7.3")

    // Coil Image Loading
    implementation("io.coil-kt:coil-compose:2.5.0")
}
`);

// 4. AndroidManifest.xml
writeFile('app/src/main/AndroidManifest.xml', `
<?xml version="1.0" encoding="utf-8"?>
<manifest xmlns:android="http://schemas.android.com/apk/res/android">

    <uses-permission android:name="android.permission.INTERNET" />
    <uses-permission android:name="android.permission.ACCESS_NETWORK_STATE" />
    <uses-permission android:name="android.permission.CAMERA" />
    <uses-permission android:name="android.permission.READ_EXTERNAL_STORAGE" android:maxSdkVersion="32" />
    <uses-permission android:name="android.permission.READ_MEDIA_IMAGES" />

    <uses-feature android:name="android.hardware.camera" android:required="false" />

    <application
        android:name=".SmartMedicalApp"
        android:allowBackup="true"
        android:icon="@mipmap/ic_launcher"
        android:label="@string/app_name"
        android:roundIcon="@mipmap/ic_launcher_round"
        android:supportsRtl="true"
        android:theme="@style/Theme.SmartMedicalTranslator">

        <activity
            android:name=".ui.MainActivity"
            android:exported="true"
            android:theme="@style/Theme.SmartMedicalTranslator">
            <intent-filter>
                <action android:name="android.intent.action.MAIN" />
                <category android:name="android.intent.category.LAUNCHER" />
            </intent-filter>
        </activity>
    </application>

</manifest>
`);

// 5. SmartMedicalApp.kt
writeFile('app/src/main/java/com/smartmedicaltranslator/app/SmartMedicalApp.kt', `
package com.smartmedicaltranslator.app

import android.app.Application
import com.smartmedicaltranslator.app.data.local.AppDatabase

class SmartMedicalApp : Application() {
    val database: AppDatabase by lazy { AppDatabase.getDatabase(this) }

    override fun onCreate() {
        super.onCreate()
    }
}
`);

// 6. DeviceCapabilityManager.kt
writeFile('app/src/main/java/com/smartmedicaltranslator/app/core/device/DeviceCapabilityManager.kt', `
package com.smartmedicaltranslator.app.core.device

import android.app.ActivityManager
import android.content.Context

enum class DeviceTier {
    TIER_1_LOW,    // 2-3 GB RAM
    TIER_2_MID,    // 4-6 GB RAM
    TIER_3_HIGH    // 8+ GB RAM
}

enum class PerformanceMode {
    POWER_SAVER,
    BALANCED,
    HIGH_PERFORMANCE
}

data class DeviceSpecs(
    val tier: DeviceTier,
    val totalRamMb: Long,
    val cpuCores: Int,
    val performanceMode: PerformanceMode,
    val maxBatchPages: Int,
    val ocrDownscaleFactor: Float
)

class DeviceCapabilityManager(private val context: Context) {
    fun detectSpecs(mode: PerformanceMode = PerformanceMode.BALANCED): DeviceSpecs {
        val actManager = context.getSystemService(Context.ACTIVITY_SERVICE) as ActivityManager
        val memInfo = ActivityManager.MemoryInfo()
        actManager.getMemoryInfo(memInfo)

        val totalRamMb = memInfo.totalMem / (1024 * 1024)
        val cores = Runtime.getRuntime().availableProcessors()

        val tier = when {
            totalRamMb <= 3200 || cores <= 2 -> DeviceTier.TIER_1_LOW
            totalRamMb >= 7500 && cores >= 8 -> DeviceTier.TIER_3_HIGH
            else -> DeviceTier.TIER_2_MID
        }

        val maxPages = when {
            tier == DeviceTier.TIER_1_LOW || mode == PerformanceMode.POWER_SAVER -> 2
            tier == DeviceTier.TIER_3_HIGH && mode == PerformanceMode.HIGH_PERFORMANCE -> 15
            else -> 6
        }

        val scale = when (tier) {
            DeviceTier.TIER_1_LOW -> 0.65f
            DeviceTier.TIER_2_MID -> 0.85f
            DeviceTier.TIER_3_HIGH -> 1.0f
        }

        return DeviceSpecs(
            tier = tier,
            totalRamMb = totalRamMb,
            cpuCores = cores,
            performanceMode = mode,
            maxBatchPages = maxPages,
            ocrDownscaleFactor = scale
        )
    }
}
`);

// 7. MedicalTermEntity.kt
writeFile('app/src/main/java/com/smartmedicaltranslator/app/data/local/MedicalTermEntity.kt', `
package com.smartmedicaltranslator.app.data.local

import androidx.room.Entity
import androidx.room.PrimaryKey

@Entity(tableName = "medical_terms")
data class MedicalTermEntity(
    @PrimaryKey val id: String,
    val english: String,
    val arabic: String,
    val definition: String,
    val domain: String,
    val abbreviations: String? = null,
    val synonyms: String? = null,
    val isFavorite: Boolean = false
)
`);

// 8. MedicalTermDao.kt
writeFile('app/src/main/java/com/smartmedicaltranslator/app/data/local/MedicalTermDao.kt', `
package com.smartmedicaltranslator.app.data.local

import androidx.room.*
import kotlinx.coroutines.flow.Flow

@Dao
interface MedicalTermDao {
    @Query("SELECT * FROM medical_terms ORDER BY english ASC")
    fun getAllTerms(): Flow<List<MedicalTermEntity>>

    @Query("SELECT * FROM medical_terms WHERE domain = :domain")
    fun getTermsByDomain(domain: String): Flow<List<MedicalTermEntity>>

    @Query("SELECT * FROM medical_terms WHERE english LIKE '%' || :query || '%' OR arabic LIKE '%' || :query || '%'")
    fun searchTerms(query: String): Flow<List<MedicalTermEntity>>

    @Insert(onConflict = OnConflictStrategy.REPLACE)
    suspend fun insertAll(terms: List<MedicalTermEntity>)

    @Update
    suspend fun updateTerm(term: MedicalTermEntity)
}
`);

// 9. AppDatabase.kt
writeFile('app/src/main/java/com/smartmedicaltranslator/app/data/local/AppDatabase.kt', `
package com.smartmedicaltranslator.app.data.local

import android.content.Context
import androidx.room.Database
import androidx.room.Room
import androidx.room.RoomDatabase

@Database(entities = [MedicalTermEntity::class], version = 1, exportSchema = false)
abstract class AppDatabase : RoomDatabase() {
    abstract fun medicalTermDao(): MedicalTermDao

    companion object {
        @Volatile
        private var INSTANCE: AppDatabase? = null

        fun getDatabase(context: Context): AppDatabase {
            return INSTANCE ?: synchronized(this) {
                val instance = Room.databaseBuilder(
                    context.applicationContext,
                    AppDatabase::class.java,
                    "medical_translator_database"
                ).build()
                INSTANCE = instance
                instance
            }
        }
    }
}
`);

// 10. MainActivity.kt
writeFile('app/src/main/java/com/smartmedicaltranslator/app/ui/MainActivity.kt', `
package com.smartmedicaltranslator.app.ui

import android.os.Bundle
import androidx.activity.ComponentActivity
import androidx.activity.compose.setContent
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Surface
import androidx.compose.ui.Modifier
import com.smartmedicaltranslator.app.ui.screens.MainScreen
import com.smartmedicaltranslator.app.ui.theme.SmartMedicalTheme

class MainActivity : ComponentActivity() {
    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        setContent {
            SmartMedicalTheme {
                Surface(
                    modifier = Modifier.fillMaxSize(),
                    color = MaterialTheme.colorScheme.background
                ) {
                    MainScreen()
                }
            }
        }
    }
}
`);

// 11. MainScreen.kt
writeFile('app/src/main/java/com/smartmedicaltranslator/app/ui/screens/MainScreen.kt', `
package com.smartmedicaltranslator.app.ui.screens

import androidx.compose.foundation.layout.*
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.filled.*
import androidx.compose.material3.*
import androidx.compose.runtime.*
import androidx.compose.ui.Modifier
import androidx.compose.ui.unit.dp

@OptIn(ExperimentalMaterial3Api::class)
@Composable
fun MainScreen() {
    var selectedTab by remember { mutableStateOf(0) }

    Scaffold(
        topBar = {
            TopAppBar(
                title = { Text("المترجم الطبي الذكي") },
                colors = TopAppBarDefaults.topAppBarColors(
                    containerColor = MaterialTheme.colorScheme.primaryContainer,
                    titleContentColor = MaterialTheme.colorScheme.onPrimaryContainer
                )
            )
        },
        bottomBar = {
            NavigationBar {
                NavigationBarItem(
                    selected = selectedTab == 0,
                    onClick = { selectedTab = 0 },
                    icon = { Icon(Icons.Default.Home, contentDescription = "الرئيسية") },
                    label = { Text("الرئيسية") }
                )
                NavigationBarItem(
                    selected = selectedTab == 1,
                    onClick = { selectedTab = 1 },
                    icon = { Icon(Icons.Default.Book, contentDescription = "القاموس") },
                    label = { Text("القاموس") }
                )
                NavigationBarItem(
                    selected = selectedTab == 2,
                    onClick = { selectedTab = 2 },
                    icon = { Icon(Icons.Default.Image, contentDescription = "ترجمة الصور") },
                    label = { Text("الصور") }
                )
                NavigationBarItem(
                    selected = selectedTab == 3,
                    onClick = { selectedTab = 3 },
                    icon = { Icon(Icons.Default.Settings, contentDescription = "الإعدادات") },
                    label = { Text("الإعدادات") }
                )
            }
        }
    ) { paddingValues ->
        Box(
            modifier = Modifier
                .fillMaxSize()
                .padding(paddingValues)
                .padding(16.dp)
        ) {
            when (selectedTab) {
                0 -> HomeScreenContent()
                1 -> Text("شاشة القاموس الطبي المحلي (15 تخصصاً)")
                2 -> Text("شاشة ترجمة الصور بالمخططات والأسهم التفاعلية")
                3 -> Text("شاشة تكييف الأداء والذاكرة ودعم واتساب وفيسبوك")
            }
        }
    }
}

@Composable
fun HomeScreenContent() {
    Column {
        Text(
            text = "ترجم، افهم، تعلّم",
            style = MaterialTheme.typography.titleMedium,
            color = MaterialTheme.colorScheme.primary
        )
        Spacer(modifier = Modifier.height(12.dp))
        Text(
            text = "المترجم الطبي الذكي المخصص لطلبة الطب والعلوم الصحية مع دعم العمل دون إنترنت (Offline)."
        )
    }
}
`);

// 12. Theme.kt
writeFile('app/src/main/java/com/smartmedicaltranslator/app/ui/theme/Theme.kt', `
package com.smartmedicaltranslator.app.ui.theme

import androidx.compose.material3.*
import androidx.compose.runtime.Composable
import androidx.compose.ui.graphics.Color

private val LightColorScheme = lightColorScheme(
    primary = Color(0xFF0284C7),
    onPrimary = Color.White,
    primaryContainer = Color(0xFFE0F2FE),
    onPrimaryContainer = Color(0xFF0369A1),
    secondary = Color(0xFF2563EB),
    background = Color(0xFFF8FAFC),
    surface = Color.White
)

@Composable
fun SmartMedicalTheme(content: @Composable () -> Unit) {
    MaterialTheme(
        colorScheme = LightColorScheme,
        content = content
    )
}
`);

// 13. Res strings & colors
writeFile('app/src/main/res/values/strings.xml', `
<resources>
    <string name="app_name">المترجم الطبي الذكي</string>
    <string name="slogan">ترجم، افهم، تعلّم</string>
</resources>
`);

writeFile('app/src/main/res/values/colors.xml', `
<resources>
    <color name="primary">#0284C7</color>
    <color name="primary_dark">#0369A1</color>
    <color name="accent">#2563EB</color>
    <color name="medical_red">#DC2626</color>
    <color name="medical_green">#059669</color>
</resources>
`);

writeFile('app/src/main/res/values/themes.xml', `
<resources>
    <style name="Theme.SmartMedicalTranslator" parent="android:Theme.Material.Light.NoActionBar">
        <item name="android:statusBarColor">@color/primary_dark</item>
    </style>
</resources>
`);

// 14. Gradle wrapper properties
writeFile('gradle/wrapper/gradle-wrapper.properties', `
distributionBase=GRADLE_USER_HOME
distributionPath=wrapper/dists
distributionUrl=https\\://services.gradle.org/distributions/gradle-8.4-bin.zip
zipStoreBase=GRADLE_USER_HOME
zipStorePath=wrapper/dists
`);

console.log('Successfully generated full Android Studio project files in ./android');

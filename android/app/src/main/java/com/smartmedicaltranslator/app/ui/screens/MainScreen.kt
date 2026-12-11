package com.smartmedicaltranslator.app.ui.screens

import androidx.compose.foundation.layout.*
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.verticalScroll
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.filled.*
import androidx.compose.material3.*
import androidx.compose.runtime.*
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.unit.dp
import com.smartmedicaltranslator.app.core.translation.TranslatorManager
import kotlinx.coroutines.launch

@OptIn(ExperimentalMaterial3Api::class)
@Composable
fun MainScreen() {
    var selectedTab by remember { mutableStateOf(0) }
    val translatorManager = remember { TranslatorManager() }

    DisposableEffect(Unit) {
        onDispose {
            translatorManager.close()
        }
    }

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
                NavigationBarItem(
                    selected = selectedTab == 4,
                    onClick = { selectedTab = 4 },
                    icon = { Icon(Icons.Default.CloudDownload, contentDescription = "النماذج") },
                    label = { Text("النماذج") }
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
                0 -> HomeScreenContent(translatorManager)
                1 -> DictionaryScreenContent()
                2 -> Text("شاشة ترجمة الصور بالمخططات والأسهم التفاعلية و OCR")
                3 -> Text("شاشة تكييف الأداء وتثبيت PWA ودعم واتساب وفيسبوك")
                4 -> OfflineModelsScreen()
            }
        }
    }
}

@Composable
fun HomeScreenContent(translatorManager: TranslatorManager) {
    val coroutineScope = rememberCoroutineScope()
    val scrollState = rememberScrollState()

    var inputWord by remember { mutableStateOf("Cardiomegaly") }
    var translatedWord by remember { mutableStateOf("") }
    var isOnlineMode by remember { mutableStateOf(false) }
    var isLoading by remember { mutableStateOf(false) }
    var downloadStatus by remember { mutableStateOf("") }

    Column(
        modifier = Modifier
            .fillMaxSize()
            .verticalScroll(scrollState)
    ) {
        Text(
            text = "ترجم، افهم، تعلّم",
            style = MaterialTheme.typography.titleMedium,
            color = MaterialTheme.colorScheme.primary
        )
        Spacer(modifier = Modifier.height(4.dp))
        Text(
            text = "المترجم الطبي الذكي المخصص لطلبة الطب والعلوم الصحية مع دعم العمل دون إنترنت (Offline) وعبر الذكاء الاصطناعي.",
            style = MaterialTheme.typography.bodySmall,
            color = MaterialTheme.colorScheme.onSurfaceVariant
        )

        Spacer(modifier = Modifier.height(16.dp))

        // Card: Offline vs Online Mode Switcher
        Card(
            modifier = Modifier.fillMaxWidth(),
            colors = CardDefaults.cardColors(containerColor = MaterialTheme.colorScheme.surfaceVariant)
        ) {
            Column(modifier = Modifier.padding(14.dp)) {
                Row(
                    modifier = Modifier.fillMaxWidth(),
                    horizontalArrangement = Arrangement.SpaceBetween,
                    verticalAlignment = Alignment.CenterVertically
                ) {
                    Column {
                        Text(
                            text = if (isOnlineMode) "الوضع: سحابي متصل (AI Online)" else "الوضع: محلي بدون إنترنت (ML Kit Offline)",
                            style = MaterialTheme.typography.labelLarge
                        )
                        Text(
                            text = if (isOnlineMode) "ترجمة سريرية موسعة عبر السيرفر والذكاء الاصطناعي" else "ترجمة فورية داخل المعالج دون استهلاك بيانات",
                            style = MaterialTheme.typography.bodySmall,
                            color = MaterialTheme.colorScheme.onSurfaceVariant
                        )
                    }
                    Switch(
                        checked = isOnlineMode,
                        onCheckedChange = {
                            isOnlineMode = it
                            translatorManager.isOnlineMode = it
                        }
                    )
                }

                Spacer(modifier = Modifier.height(8.dp))

                // Download Offline Model button
                OutlinedButton(
                    onClick = {
                        coroutineScope.launch {
                            downloadStatus = "جاري فحص وتنزيل حزمة الترجمة العربية..."
                            val success = translatorManager.downloadOfflineModel()
                            downloadStatus = if (success) "تم تنزيل حزمة الترجمة بنجاح!" else "فشل التنزيل، تأكد من الاتصال."
                        }
                    },
                    modifier = Modifier.fillMaxWidth()
                ) {
                    Icon(Icons.Default.Download, contentDescription = null, modifier = Modifier.size(18.dp))
                    Spacer(modifier = Modifier.width(8.dp))
                    Text("تنزيل حزمة الترجمة العربية للعمل بدون إنترنت")
                }

                if (downloadStatus.isNotEmpty()) {
                    Spacer(modifier = Modifier.height(4.dp))
                    Text(
                        text = downloadStatus,
                        style = MaterialTheme.typography.bodySmall,
                        color = MaterialTheme.colorScheme.primary
                    )
                }
            }
        }

        Spacer(modifier = Modifier.height(16.dp))

        // Word Translation Card (TranslatorManager test)
        Card(
            modifier = Modifier.fillMaxWidth(),
            elevation = CardDefaults.cardElevation(defaultElevation = 2.dp)
        ) {
            Column(modifier = Modifier.padding(16.dp)) {
                Text(
                    text = "ترجمة المصطلحات الطبية الفورية",
                    style = MaterialTheme.typography.titleSmall
                )
                Spacer(modifier = Modifier.height(8.dp))

                OutlinedTextField(
                    value = inputWord,
                    onValueChange = { inputWord = it },
                    label = { Text("المصطلح الطبي بالإنجليزية") },
                    modifier = Modifier.fillMaxWidth(),
                    singleLine = true
                )

                Spacer(modifier = Modifier.height(12.dp))

                Button(
                    onClick = {
                        coroutineScope.launch {
                            isLoading = true
                            translatorManager.isOnlineMode = isOnlineMode
                            translatedWord = translatorManager.translateWord(inputWord)
                            isLoading = false
                        }
                    },
                    modifier = Modifier.fillMaxWidth(),
                    enabled = !isLoading && inputWord.isNotBlank()
                ) {
                    if (isLoading) {
                        CircularProgressIndicator(
                            modifier = Modifier.size(20.dp),
                            color = MaterialTheme.colorScheme.onPrimary
                        )
                        Spacer(modifier = Modifier.width(8.dp))
                        Text("جاري الترجمة...")
                    } else {
                        Icon(Icons.Default.Translate, contentDescription = null)
                        Spacer(modifier = Modifier.width(8.dp))
                        Text("ترجمة المصطلح")
                    }
                }

                if (translatedWord.isNotEmpty()) {
                    Spacer(modifier = Modifier.height(12.dp))
                    Surface(
                        modifier = Modifier.fillMaxWidth(),
                        color = MaterialTheme.colorScheme.primaryContainer,
                        shape = MaterialTheme.shapes.medium
                    ) {
                        Column(modifier = Modifier.padding(12.dp)) {
                            Text(
                                text = "الترجمة الطبية:",
                                style = MaterialTheme.typography.labelSmall,
                                color = MaterialTheme.colorScheme.onPrimaryContainer
                            )
                            Spacer(modifier = Modifier.height(4.dp))
                            Text(
                                text = translatedWord,
                                style = MaterialTheme.typography.titleMedium,
                                color = MaterialTheme.colorScheme.onPrimaryContainer
                            )
                        }
                    }
                }
            }
        }
    }
}

@Composable
fun DictionaryScreenContent() {
    Column {
        Text(
            text = "القاموس الطبي المحلي الموسع",
            style = MaterialTheme.typography.titleMedium
        )
        Spacer(modifier = Modifier.height(8.dp))
        Text(
            text = "أكثر من 500 مصطلح سريري وتشريحي وفارماكولوجي مخزن محلياً في Room Database ويعمل 100% دون اتصال.",
            style = MaterialTheme.typography.bodyMedium
        )
    }
}

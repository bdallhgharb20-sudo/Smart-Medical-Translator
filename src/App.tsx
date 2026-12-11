import React, { useState, useEffect } from 'react';
import { Navbar } from './components/Navbar';
import { BottomNav, TabType } from './components/BottomNav';
import { DeviceTierModal } from './components/DeviceTierModal';
import { AndroidCodeModal } from './components/AndroidCodeModal';
import { SearchHistoryModal } from './components/SearchHistoryModal';
import { OfflineIndicator } from './components/OfflineIndicator';
import { NightStudyModeModal, NightStudyTheme } from './components/NightStudyModeModal';
import { AIKeyConfigModal } from './components/AIKeyConfigModal';
import { MemoryManagementModal } from './components/MemoryManagementModal';
import { GlobalDictionaryContextMenu } from './components/GlobalDictionaryContextMenu';
import { FloatingAIChatButton } from './components/FloatingAIChatButton';

import { HomeScreen } from './screens/HomeScreen';
import { TranslateScreen } from './screens/TranslateScreen';
import { ImageTranslateScreen } from './screens/ImageTranslateScreen';
import { DocumentTranslateScreen } from './screens/DocumentTranslateScreen';
import { WordByWordScreen } from './screens/WordByWordScreen';
import { LectureExplainerScreen } from './screens/LectureExplainerScreen';
import { SummarizerScreen } from './screens/SummarizerScreen';
import { SplitterScreen } from './screens/SplitterScreen';
import { DictionaryScreen } from './screens/DictionaryScreen';
import { LibraryScreen } from './screens/LibraryScreen';
import { SettingsScreen } from './screens/SettingsScreen';
import { ToolsScreen } from './screens/ToolsScreen';
import { StudyPlannerScreen } from './screens/StudyPlannerScreen';
import { OCRScannerScreen } from './screens/OCRScannerScreen';
import { OfflineModelsScreen } from './screens/OfflineModelsScreen';
import { AIChatScreen } from './screens/AIChatScreen';

import { aiSettingsService } from './core/ai/AISettingsService';
import { offlineReadinessService } from './core/pwa/OfflineReadinessService';
import { AppConnectivityMode } from './types';
import { checkBrowserAndNativeOnline } from './hooks/useOnlineStatus';
import { ChevronRight, ArrowRight } from 'lucide-react';

export default function App() {
  const [activeTab, setActiveTab] = useState<TabType>('home');
  const [activeScreen, setActiveScreen] = useState<string>('home');
  const [screenPayload, setScreenPayload] = useState<any>(null);
  const [chatSourceScreen, setChatSourceScreen] = useState<string>('home');

  const [connectivity, setConnectivity] = useState<AppConnectivityMode>(() => {
    if (typeof localStorage !== 'undefined') {
      const saved = localStorage.getItem('smt_connectivity_mode');
      if (saved === 'offline' || saved === 'online') return saved;
    }
    return checkBrowserAndNativeOnline() ? 'online' : 'offline';
  });
  const handleToggleConnectivity = (nextMode: AppConnectivityMode) => {
    setConnectivity(nextMode);
    if (typeof localStorage !== 'undefined') {
      try {
        localStorage.setItem('smt_connectivity_mode', nextMode);
      } catch {
        // ignore
      }
    }
  };
  const [fontSize, setFontSize] = useState<'normal' | 'medium' | 'large'>('normal');

  useEffect(() => {
    aiSettingsService.syncCssVariables();
    const timer = window.setTimeout(() => {
      offlineReadinessService.warmCriticalOfflineAssets().catch(() => {});
    }, 1500);
    return () => window.clearTimeout(timer);
  }, []);

  const [nightStudyTheme, setNightStudyTheme] = useState<NightStudyTheme>(() => {
    if (typeof window !== 'undefined') {
      const saved = localStorage.getItem('smt_night_study_theme');
      if (saved === 'day' || saved === 'dark_clinical' || saved === 'warm_sepia' || saved === 'oled_black') {
        return saved;
      }
      return localStorage.getItem('smt_dark_mode') === 'true' ? 'dark_clinical' : 'day';
    }
    return 'day';
  });

  const [dimImages, setDimImages] = useState<boolean>(() => {
    if (typeof window !== 'undefined') {
      return localStorage.getItem('smt_dim_images') === 'true';
    }
    return false;
  });

  const [deviceModalOpen, setDeviceModalOpen] = useState<boolean>(false);
  const [androidCodeModalOpen, setAndroidCodeModalOpen] = useState<boolean>(false);
  const [searchHistoryModalOpen, setSearchHistoryModalOpen] = useState<boolean>(false);
  const [nightStudyModalOpen, setNightStudyModalOpen] = useState<boolean>(false);
  const [aiKeyModalOpen, setAiKeyModalOpen] = useState<boolean>(false);
  const [memoryModalOpen, setMemoryModalOpen] = useState<boolean>(false);

  // Sync theme and night-study classes on <html>
  useEffect(() => {
    const root = document.documentElement;
    root.classList.remove('dark', 'night-study-warm', 'night-study-oled', 'night-study-dim-images');

    if (nightStudyTheme === 'day') {
      localStorage.setItem('smt_dark_mode', 'false');
    } else {
      root.classList.add('dark');
      localStorage.setItem('smt_dark_mode', 'true');
      if (nightStudyTheme === 'warm_sepia') {
        root.classList.add('night-study-warm');
      } else if (nightStudyTheme === 'oled_black') {
        root.classList.add('night-study-oled');
      }
    }

    if (dimImages) {
      root.classList.add('night-study-dim-images');
    }

    localStorage.setItem('smt_night_study_theme', nightStudyTheme);
    localStorage.setItem('smt_dim_images', String(dimImages));
  }, [nightStudyTheme, dimImages]);

  // Sync font size
  const cycleFontSize = () => {
    if (fontSize === 'normal') setFontSize('medium');
    else if (fontSize === 'medium') setFontSize('large');
    else setFontSize('normal');
  };

  const handleNavigateTo = (screenKey: string, payload?: any) => {
    if (screenKey === 'memory_manager') {
      setMemoryModalOpen(true);
      return;
    }

    if (screenKey === 'ai_chat' && activeScreen !== 'ai_chat') {
      setChatSourceScreen(activeScreen);
    }

    setScreenPayload(payload || null);
    setActiveScreen(screenKey);

    // Sync active bottom tab if appropriate
    if (screenKey === 'home') setActiveTab('home');
    else if (screenKey === 'library') setActiveTab('library');
    else if (screenKey === 'dictionary') setActiveTab('dictionary');
    else if (screenKey === 'settings') setActiveTab('settings');
    else if (screenKey === 'tools') setActiveTab('tools');
    
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const handleSelectTab = (tab: TabType) => {
    setActiveTab(tab);
    setScreenPayload(null);
    setActiveScreen(tab);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const handleSelectHistoryQuery = (query: string, type: 'dictionary' | 'translation') => {
    if (type === 'dictionary') {
      handleNavigateTo('dictionary', { searchQuery: query });
    } else {
      handleNavigateTo('translate', { initialText: query });
    }
  };

  // Font scale class
  const fontClass =
    fontSize === 'large' ? 'text-[17px]' : fontSize === 'medium' ? 'text-[15.5px]' : 'text-[14px]';

  return (
    <div className={`min-h-screen bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-slate-100 flex flex-col transition-colors ${fontClass}`}>
      
      {/* Top Navbar */}
      <Navbar
        connectivity={connectivity}
        onToggleConnectivity={handleToggleConnectivity}
        onOpenDeviceModal={() => setDeviceModalOpen(true)}
        onOpenAndroidCodeModal={() => setAndroidCodeModalOpen(true)}
        onOpenSearchHistoryModal={() => setSearchHistoryModalOpen(true)}
        onOpenAIKeyModal={() => setAiKeyModalOpen(true)}
        fontSize={fontSize}
        onCycleFontSize={cycleFontSize}
        darkMode={nightStudyTheme !== 'day'}
        onToggleDarkMode={() => setNightStudyTheme(t => (t === 'day' ? 'dark_clinical' : 'day'))}
        nightStudyTheme={nightStudyTheme}
        onOpenNightStudyModal={() => setNightStudyModalOpen(true)}
      />

      {/* Sub-screen Breadcrumb Navigation Bar */}
      {activeScreen !== 'home' &&
        activeScreen !== 'library' &&
        activeScreen !== 'tools' &&
        activeScreen !== 'dictionary' &&
        activeScreen !== 'settings' && (
          <div className="bg-white/80 dark:bg-slate-900/80 backdrop-blur-xs border-b border-slate-200/80 dark:border-slate-800 px-4 py-2 text-xs">
            <div className="max-w-6xl mx-auto flex items-center gap-2 text-slate-500">
              <button
                onClick={() => handleNavigateTo('home')}
                className="hover:text-blue-600 font-bold flex items-center gap-1"
              >
                <span>الرئيسية</span>
              </button>
              <span>/</span>
              <span className="font-bold text-slate-800 dark:text-slate-200">
                {activeScreen === 'image_translate'
                  ? 'ترجمة الصور والرسومات كلمة بكلمة'
                  : activeScreen === 'document_translate'
                  ? 'ترجمة وتحويل ملفات PDF والمستندات'
                  : activeScreen === 'translate'
                  ? 'الترجمة الطبية الثنائية'
                  : activeScreen === 'word_by_word'
                  ? 'الترجمة التعليمية كلمة بكلمة'
                  : activeScreen === 'lecture_explainer'
                  ? 'اشرح لي المحاضرة'
                  : activeScreen === 'summarizer'
                  ? 'لخّص لي الملزمة'
                  : activeScreen === 'splitter'
                  ? 'قسّم الملزمة'
                  : activeScreen === 'ocr_scanner'
                  ? 'ماسح OCR الطبي أوفلاين'
                  : activeScreen === 'offline_models'
                  ? 'إدارة نماذج الترجمة الطبية أوفلاين'
                  : activeScreen === 'study_planner' || activeScreen === 'study_stats' || activeScreen === 'study_reminders'
                  ? 'تنظيم وإحصائيات المذاكرة'
                  : activeScreen === 'quiz'
                  ? 'اختبارات ذاتية (Quiz)'
                  : activeScreen === 'flashcards'
                  ? 'بطاقات الفلاش'
                  : activeScreen === 'ai_chat'
                  ? 'الدردشة الطبية مع الذكاء الاصطناعي'
                  : activeScreen}
              </span>
            </div>
          </div>
        )}

      {/* Main View Port */}
      <main className="flex-1">
        {activeScreen === 'home' && (
          <HomeScreen
            connectivity={connectivity}
            onNavigateTo={handleNavigateTo}
            onOpenSettings={() => handleSelectTab('settings')}
            onOpenAIKeyModal={() => setAiKeyModalOpen(true)}
          />
        )}

        {activeScreen === 'translate' && (
          <TranslateScreen
            connectivity={connectivity}
            initialText={screenPayload?.initialText}
            onNavigateTo={handleNavigateTo}
            onOpenAIKeyModal={() => setAiKeyModalOpen(true)}
          />
        )}

        {activeScreen === 'image_translate' && (
          <ImageTranslateScreen
            connectivity={connectivity}
            initialCustomImage={screenPayload?.customImage || screenPayload?.imageSrc || screenPayload?.image}
            initialFileName={screenPayload?.fileName}
            jobId={screenPayload?.jobId}
            onNavigateTo={handleNavigateTo}
          />
        )}

        {activeScreen === 'document_translate' && (
          <DocumentTranslateScreen
            connectivity={connectivity}
            initialFileId={screenPayload?.fileId || screenPayload?.initialFileId}
            initialFileName={screenPayload?.fileName || screenPayload?.initialFileName}
            initialFileType={screenPayload?.fileType || screenPayload?.initialFileType || screenPayload?.defaultType || 'pdf'}
            initialRawContent={screenPayload?.rawContent || screenPayload?.initialRawContent}
            initialRawBuffer={screenPayload?.rawBuffer || screenPayload?.initialRawBuffer}
            autoLoadSamplePdf={Boolean(screenPayload?.autoLoadSamplePdf)}
            jobId={screenPayload?.jobId}
            onNavigateTo={handleNavigateTo}
          />
        )}

        {activeScreen === 'word_by_word' && (
          <WordByWordScreen
            connectivity={connectivity}
            initialText={screenPayload?.initialText}
            onNavigateTo={handleNavigateTo}
          />
        )}

        {activeScreen === 'lecture_explainer' && (
          <LectureExplainerScreen
            connectivity={connectivity}
            initialText={screenPayload?.initialText}
            onNavigateTo={handleNavigateTo}
          />
        )}

        {activeScreen === 'summarizer' && (
          <SummarizerScreen
            connectivity={connectivity}
            initialText={screenPayload?.initialText}
            onNavigateTo={handleNavigateTo}
          />
        )}

        {activeScreen === 'splitter' && (
          <SplitterScreen
            initialFileName={screenPayload?.fileName}
            initialFileType={screenPayload?.fileType}
            initialRawBuffer={screenPayload?.rawBuffer}
            initialRawContent={screenPayload?.rawContent}
            onNavigateTo={handleNavigateTo}
          />
        )}

        {activeScreen === 'tools' && (
          <ToolsScreen onNavigateTo={handleNavigateTo} />
        )}

        {activeScreen === 'offline_models' && (
          <OfflineModelsScreen
            connectivity={connectivity}
            onNavigateTo={handleNavigateTo}
          />
        )}

        {activeScreen === 'ocr_scanner' && (
          <OCRScannerScreen
            connectivity={connectivity}
            initialImage={screenPayload?.image || screenPayload?.customImage || screenPayload?.imageSrc}
            onNavigateTo={handleNavigateTo}
          />
        )}

        {(activeScreen === 'study_planner' || activeScreen === 'study_stats' || activeScreen === 'study_reminders') && (
          <StudyPlannerScreen
            onNavigateTo={handleNavigateTo}
            initialTab={
              activeScreen === 'study_reminders'
                ? 'reminders'
                : screenPayload?.tab || 'analytics'
            }
          />
        )}

        {(activeScreen === 'dictionary' || activeScreen === 'quiz' || activeScreen === 'flashcards') && (
          <DictionaryScreen
            initialSearchQuery={screenPayload?.searchQuery || screenPayload?.term}
            initialTab={
              activeScreen === 'quiz'
                ? 'quiz'
                : activeScreen === 'flashcards'
                ? 'flashcards'
                : screenPayload?.tab || 'dictionary'
            }
            onNavigateTo={handleNavigateTo}
          />
        )}

        {activeScreen === 'library' && (
          <LibraryScreen onNavigateTo={handleNavigateTo} />
        )}

        {activeScreen === 'settings' && (
          <SettingsScreen
            fontSize={fontSize}
            onSetFontSize={setFontSize}
            darkMode={nightStudyTheme !== 'day'}
            onToggleDarkMode={() => setNightStudyTheme(t => (t === 'day' ? 'dark_clinical' : 'day'))}
            onOpenDeviceModal={() => setDeviceModalOpen(true)}
            onOpenAndroidCodeModal={() => setAndroidCodeModalOpen(true)}
            nightStudyTheme={nightStudyTheme}
            onChangeNightStudyTheme={setNightStudyTheme}
            dimImages={dimImages}
            onToggleDimImages={setDimImages}
            onOpenNightStudyModal={() => setNightStudyModalOpen(true)}
            onOpenAIKeyModal={() => setAiKeyModalOpen(true)}
            onNavigateTo={handleNavigateTo}
          />
        )}

        {activeScreen === 'ai_chat' && (
          <AIChatScreen
            connectivity={connectivity}
            sourceScreenContext={chatSourceScreen}
            onNavigateTo={handleNavigateTo}
          />
        )}
      </main>

      {/* Floating AI Chat Button */}
      <FloatingAIChatButton
        visible={activeScreen !== 'ai_chat'}
        onClick={() => handleNavigateTo('ai_chat')}
      />

      {/* Bottom Navigation */}
      <BottomNav activeTab={activeTab} onSelectTab={handleSelectTab} />

      {/* Modals */}
      <DeviceTierModal
        isOpen={deviceModalOpen}
        onClose={() => setDeviceModalOpen(false)}
      />

      <AndroidCodeModal
        isOpen={androidCodeModalOpen}
        onClose={() => setAndroidCodeModalOpen(false)}
      />

      <SearchHistoryModal
        isOpen={searchHistoryModalOpen}
        onClose={() => setSearchHistoryModalOpen(false)}
        onSelectQuery={handleSelectHistoryQuery}
      />

      {/* Night Study Mode & Eye Care Modal */}
      <NightStudyModeModal
        isOpen={nightStudyModalOpen}
        onClose={() => setNightStudyModalOpen(false)}
        currentTheme={nightStudyTheme}
        onChangeTheme={setNightStudyTheme}
        dimImages={dimImages}
        onToggleDimImages={setDimImages}
      />

      {/* AI Key Configuration & Provider Modal */}
      <AIKeyConfigModal
        isOpen={aiKeyModalOpen}
        onClose={() => setAiKeyModalOpen(false)}
        onOpenSettings={() => handleSelectTab('settings')}
      />

      {/* Memory & Cache Management Modal */}
      <MemoryManagementModal
        isOpen={memoryModalOpen}
        onClose={() => setMemoryModalOpen(false)}
        onNavigateToSplitter={() => handleNavigateTo('splitter')}
      />

      {/* Offline Status & IndexedDB Availability Indicator */}
      <OfflineIndicator />

      {/* Global Context-Menu & Quick Dictionary Lookup (Long-press / Selection Pop-up) */}
      <GlobalDictionaryContextMenu
        onNavigateToDictionary={(term) => handleNavigateTo('dictionary', { searchQuery: term })}
      />

    </div>
  );
}

import React, { useState, useEffect } from 'react';
import {
  Wifi,
  WifiOff,
  Cpu,
  Moon,
  Sun,
  Type,
  FileCode2,
  ChevronDown,
  History,
  Glasses,
  Sparkles,
  Key
} from 'lucide-react';
import { AppConnectivityMode, DeviceProfile } from '../types';
import { deviceCapabilityManager } from '../core/device/DeviceCapabilityManager';
import { PWAInstallButton } from './PWAInstallButton';
import { NightStudyTheme } from './NightStudyModeModal';
import { aiSettingsService, AIConfig } from '../core/ai/AISettingsService';

interface NavbarProps {
  connectivity: AppConnectivityMode;
  onToggleConnectivity: (mode: AppConnectivityMode) => void;
  onOpenDeviceModal: () => void;
  onOpenAndroidCodeModal: () => void;
  onOpenSearchHistoryModal: () => void;
  onOpenAIKeyModal: () => void;
  fontSize: 'normal' | 'medium' | 'large';
  onCycleFontSize: () => void;
  darkMode: boolean;
  onToggleDarkMode: () => void;
  nightStudyTheme: NightStudyTheme;
  onOpenNightStudyModal: () => void;
}

export const Navbar: React.FC<NavbarProps> = ({
  connectivity,
  onToggleConnectivity,
  onOpenDeviceModal,
  onOpenAndroidCodeModal,
  onOpenSearchHistoryModal,
  onOpenAIKeyModal,
  fontSize,
  onCycleFontSize,
  darkMode,
  onToggleDarkMode,
  nightStudyTheme,
  onOpenNightStudyModal
}) => {
  const [profile, setProfile] = useState<DeviceProfile>(deviceCapabilityManager.getProfile());
  const [aiConfig, setAiConfig] = useState<AIConfig>(aiSettingsService.getConfig());

  useEffect(() => {
    const unsubDev = deviceCapabilityManager.subscribe(p => setProfile(p));
    const unsubAi = aiSettingsService.subscribe(c => setAiConfig(c));
    return () => {
      unsubDev();
      unsubAi();
    };
  }, []);

  return (
    <header className="sticky top-0 z-40 bg-white/95 dark:bg-slate-900/95 backdrop-blur-md border-b border-slate-200 dark:border-slate-800 transition-colors">
      <div className="max-w-7xl mx-auto px-3 sm:px-6 h-16 flex items-center justify-between gap-2">
        {/* Brand Identity */}
        <div className="flex items-center gap-2.5 min-w-0">
          <img
            src="/app-icon.png"
            alt="أيقونة المترجم الطبي الذكي"
            className="w-10 h-10 rounded-xl object-cover shrink-0 border border-slate-200 dark:border-slate-700"
            referrerPolicy="no-referrer"
          />
          <div className="min-w-0">
            <h1 className="text-sm sm:text-base font-extrabold text-slate-900 dark:text-white tracking-tight leading-tight truncate">
              المترجم الطبي الذكي
            </h1>
            <p className="text-[11px] text-slate-500 dark:text-slate-400 font-medium truncate">
              إعداد عبدالله غارب
            </p>
          </div>
        </div>

        {/* Action Controls (Single-line, 44px touch targets on mobile) */}
        <div className="flex items-center gap-1 sm:gap-1.5 shrink-0">
          {/* Search History */}
          <button
            type="button"
            onClick={onOpenSearchHistoryModal}
            title="تاريخ وسجل البحث والترجمة"
            aria-label="تاريخ وسجل البحث والترجمة"
            className="min-h-[40px] min-w-[40px] sm:min-h-[36px] sm:px-2.5 inline-flex items-center justify-center gap-1.5 rounded-xl text-xs font-bold bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-200 border border-slate-200 dark:border-slate-700 hover:bg-slate-200 dark:hover:bg-slate-700 transition-colors whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sky-500"
          >
            <History className="w-4 h-4 text-sky-600 dark:text-sky-400 shrink-0" />
            <span className="hidden md:inline">السجل</span>
          </button>

          {/* Connectivity Mode Switch */}
          <button
            type="button"
            onClick={() => onToggleConnectivity(connectivity === 'offline' ? 'online' : 'offline')}
            title="التبديل بين وضع العمل المحلي (Offline) والعمل السحابي (Online)"
            aria-label="تبديل وضع الاتصال"
            className={`min-h-[40px] min-w-[40px] sm:min-h-[36px] px-2 sm:px-2.5 inline-flex items-center justify-center gap-1.5 rounded-xl text-xs font-bold transition-colors border whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sky-500 ${
              connectivity === 'offline'
                ? 'bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-200 border-slate-200 dark:border-slate-700 hover:bg-slate-200 dark:hover:bg-slate-700'
                : 'bg-sky-50 dark:bg-sky-950/60 text-sky-700 dark:text-sky-300 border-sky-200 dark:border-sky-800 hover:bg-sky-100 dark:hover:bg-sky-900/60'
            }`}
          >
            {connectivity === 'offline' ? (
              <>
                <WifiOff className="w-4 h-4 text-amber-600 dark:text-amber-400 shrink-0" />
                <span className="hidden sm:inline">أوفلاين</span>
              </>
            ) : (
              <>
                <Wifi className="w-4 h-4 text-sky-600 dark:text-sky-400 shrink-0" />
                <span className="hidden sm:inline">متصل AI</span>
              </>
            )}
          </button>

          {/* AI Model & Server Proxy Button */}
          <button
            type="button"
            onClick={onOpenAIKeyModal}
            title="إعدادات نموذج الذكاء الاصطناعي"
            aria-label="إعدادات الذكاء الاصطناعي"
            className={`min-h-[40px] min-w-[40px] sm:min-h-[36px] px-2 sm:px-2.5 inline-flex items-center justify-center gap-1.5 rounded-xl text-xs font-bold transition-colors border whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sky-500 ${
              aiConfig.serverAvailable && !aiConfig.preferOffline
                ? 'bg-emerald-50 dark:bg-emerald-950/60 text-emerald-700 dark:text-emerald-300 border-emerald-200 dark:border-emerald-800'
                : 'bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-200 border-slate-200 dark:border-slate-700 hover:bg-slate-200 dark:hover:bg-slate-700'
            }`}
          >
            {aiConfig.serverAvailable && !aiConfig.preferOffline ? (
              <>
                <Sparkles className="w-4 h-4 text-emerald-600 dark:text-emerald-400 shrink-0" />
                <span className="hidden sm:inline">
                  {aiConfig.provider === 'openai'
                    ? 'ChatGPT نشط'
                    : aiConfig.provider === 'custom'
                      ? aiConfig.providersStatus?.custom?.label || 'مزود مخصص'
                      : 'Gemini نشط'}
                </span>
              </>
            ) : (
              <>
                <Key className="w-4 h-4 text-amber-600 dark:text-amber-400 shrink-0" />
                <span className="hidden sm:inline">نموذج AI</span>
              </>
            )}
          </button>

          {/* Device Capability Tier */}
          <button
            type="button"
            onClick={onOpenDeviceModal}
            className="hidden lg:inline-flex items-center gap-1.5 px-2.5 min-h-[36px] rounded-xl text-xs font-semibold bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300 hover:bg-slate-200 dark:hover:bg-slate-700 transition-colors border border-slate-200 dark:border-slate-700 whitespace-nowrap shrink-0"
            title="فاحص قدرات الجهاز وتكييف الأداء"
          >
            <Cpu className="w-3.5 h-3.5 text-sky-600 dark:text-sky-400 shrink-0" />
            <span>
              {profile.tier === 'tier1_low' ? 'خفيف' : profile.tier === 'tier3_high' ? 'أداء عالي' : 'متوسط'}
            </span>
            <ChevronDown className="w-3 h-3 text-slate-400 shrink-0" />
          </button>

          {/* PWA Install Button (desktop / tablet compact) */}
          <div className="hidden md:flex shrink-0">
            <PWAInstallButton compact />
          </div>

          {/* Android Code Source Button */}
          <button
            type="button"
            onClick={onOpenAndroidCodeModal}
            title="عرض وتصدير مشروع Android Studio"
            className="hidden xl:inline-flex items-center gap-1.5 px-2.5 min-h-[36px] rounded-xl text-xs font-semibold bg-emerald-50 dark:bg-emerald-950/40 text-emerald-700 dark:text-emerald-300 border border-emerald-200 dark:border-emerald-800 hover:bg-emerald-100 dark:hover:bg-emerald-900/50 transition-colors whitespace-nowrap shrink-0"
          >
            <FileCode2 className="w-3.5 h-3.5 shrink-0" />
            <span>Android</span>
          </button>

          {/* Font Scale */}
          <button
            type="button"
            onClick={onCycleFontSize}
            className="hidden sm:inline-flex min-h-[36px] min-w-[36px] items-center justify-center rounded-xl text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sky-500"
            title={`تغيير حجم الخط (${fontSize === 'normal' ? 'عادي' : fontSize === 'medium' ? 'متوسط' : 'كبير'})`}
            aria-label="تغيير حجم الخط"
          >
            <Type className="w-4 h-4" />
          </button>

          {/* Night Study Mode */}
          <button
            type="button"
            onClick={onOpenNightStudyModal}
            className={`min-h-[40px] min-w-[40px] sm:min-h-[36px] sm:px-2.5 inline-flex items-center justify-center gap-1.5 rounded-xl text-xs font-bold transition-colors whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sky-500 ${
              nightStudyTheme === 'warm_sepia'
                ? 'bg-amber-100 dark:bg-amber-950/70 text-amber-800 dark:text-amber-300 border border-amber-300 dark:border-amber-700'
                : nightStudyTheme === 'oled_black'
                ? 'bg-slate-900 text-slate-100 border border-slate-700'
                : 'text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800'
            }`}
            title="وضع المذاكرة الليلي السريري وحماية العين"
            aria-label="وضع المذاكرة الليلي"
          >
            <Glasses className="w-4 h-4 text-amber-500 shrink-0" />
            <span className="hidden xl:inline">
              {nightStudyTheme === 'warm_sepia' ? 'حماية العين' : nightStudyTheme === 'oled_black' ? 'OLED' : 'المذاكرة'}
            </span>
          </button>

          {/* Light / Dark Mode Toggle */}
          <button
            type="button"
            onClick={onToggleDarkMode}
            className="min-h-[40px] min-w-[40px] sm:min-h-[36px] sm:min-w-[36px] inline-flex items-center justify-center rounded-xl bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-200 border border-slate-200 dark:border-slate-700 hover:bg-slate-200 dark:hover:bg-slate-700 transition-colors shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sky-500"
            title={darkMode ? 'التبديل إلى الوضع الفاتح' : 'التبديل إلى الوضع الداكن'}
            aria-label={darkMode ? 'الوضع الفاتح' : 'الوضع الداكن'}
          >
            {darkMode ? <Sun className="w-4 h-4 text-amber-400" /> : <Moon className="w-4 h-4 text-slate-700" />}
          </button>
        </div>
      </div>
    </header>
  );
};

import React, { useState, useEffect } from 'react';
import {
  Moon,
  Sun,
  Eye,
  Sparkles,
  X,
  Check,
  Shield,
  Clock,
  Glasses,
  Zap,
  Smartphone
} from 'lucide-react';

export type NightStudyTheme = 'day' | 'dark_clinical' | 'warm_sepia' | 'oled_black';

interface NightStudyModeModalProps {
  isOpen: boolean;
  onClose: () => void;
  currentTheme: NightStudyTheme;
  onChangeTheme: (theme: NightStudyTheme) => void;
  dimImages: boolean;
  onToggleDimImages: (enabled: boolean) => void;
}

export const NightStudyModeModal: React.FC<NightStudyModeModalProps> = ({
  isOpen,
  onClose,
  currentTheme,
  onChangeTheme,
  dimImages,
  onToggleDimImages
}) => {
  const [breakTimerActive, setBreakTimerActive] = useState<boolean>(() => {
    if (typeof localStorage !== 'undefined') {
      return localStorage.getItem('smt_eye_break_timer') === 'true';
    }
    return false;
  });

  if (!isOpen) return null;

  const handleToggleBreakTimer = (val: boolean) => {
    setBreakTimerActive(val);
    if (typeof localStorage !== 'undefined') {
      localStorage.setItem('smt_eye_break_timer', String(val));
    }
  };

  const themes: {
    id: NightStudyTheme;
    title: string;
    description: string;
    icon: any;
    badge?: string;
    color: string;
  }[] = [
    {
      id: 'warm_sepia',
      title: 'وضع حماية العين الدافئ (Night Shift)',
      description: 'فلتر كهرماني مريح يقلل انبعاث الضوء الأزرق الضار بالعين لتفادي الأرق وإجهاد العين أثناء المذاكرة المتأخرة والمناوبات.',
      icon: Eye,
      badge: 'موصى به للمذاكرة الطويلة',
      color: 'from-amber-500 to-orange-600'
    },
    {
      id: 'oled_black',
      title: 'وضع السواد التام (OLED Pure Black)',
      description: 'خلفية سوداء حالكة 100% بدون أي توهج، تطفئ بكسلات شاشات الهواتف الحديثة وتوفر أقصى قدر من البطارية في الظلام.',
      icon: Smartphone,
      badge: 'موفر للبطارية',
      color: 'from-slate-800 to-black'
    },
    {
      id: 'dark_clinical',
      title: 'الوضع الليلي السريري الكلاسيكي (Slate Dark)',
      description: 'درجات رمادية هادئة ومتوازنة مريحة للنصوص الطبية والتشريحية دون إبهار بصري.',
      icon: Moon,
      color: 'from-indigo-600 to-violet-700'
    },
    {
      id: 'day',
      title: 'الوضع النهاري الفاتح (Daylight)',
      description: 'إضاءة واضحة ومتباينة مخصصة للأماكن المضاءة جيداً وقاعات المحاضرات والمستشفيات نهاراً.',
      icon: Sun,
      color: 'from-amber-400 to-yellow-500'
    }
  ];

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-4 bg-slate-950/70 backdrop-blur-xs animate-fadeIn">
      <div className="bg-white dark:bg-slate-900 rounded-3xl max-w-xl w-full flex flex-col shadow-2xl border border-slate-200 dark:border-slate-800 text-right overflow-hidden">
        
        {/* Header */}
        <div className="p-5 border-b border-slate-100 dark:border-slate-800 flex items-center justify-between">
          <button
            onClick={onClose}
            className="p-1.5 text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 rounded-xl transition-colors"
          >
            <X className="w-5 h-5" />
          </button>

          <div className="flex items-center gap-2">
            <div>
              <h3 className="text-base font-black text-slate-900 dark:text-white flex items-center gap-2">
                <Glasses className="w-5 h-5 text-amber-500" />
                <span>وضع المذاكرة الليلي وحماية العين</span>
              </h3>
              <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5">
                تخصيص بيئة القراءة والمذاكرة الليلية لحماية الشبكية وتفادي الإجهاد البصري
              </p>
            </div>
          </div>
        </div>

        {/* Themes Selection */}
        <div className="p-5 space-y-3 overflow-y-auto max-h-[60vh]">
          {themes.map(th => {
            const isSelected = currentTheme === th.id;
            const Icon = th.icon;

            return (
              <div
                key={th.id}
                onClick={() => onChangeTheme(th.id)}
                className={`p-4 rounded-2xl border text-right cursor-pointer transition-all flex items-start gap-3.5 ${
                  isSelected
                    ? 'bg-amber-50/70 dark:bg-amber-950/30 border-amber-500 ring-2 ring-amber-500/20 shadow-sm'
                    : 'bg-slate-50/70 dark:bg-slate-800/40 border-slate-200 dark:border-slate-800 hover:border-slate-300 dark:hover:border-slate-700'
                }`}
              >
                <div className={`p-3 rounded-2xl bg-gradient-to-tr ${th.color} text-white shrink-0 shadow-sm`}>
                  <Icon className="w-5 h-5" />
                </div>

                <div className="flex-1 min-w-0">
                  <div className="flex items-center justify-between gap-2 mb-1">
                    <div className="flex items-center gap-2">
                      <span className="text-xs sm:text-sm font-extrabold text-slate-900 dark:text-white">
                        {th.title}
                      </span>
                      {th.badge && (
                        <span className="text-[9px] px-2 py-0.5 rounded-full bg-amber-100 dark:bg-amber-900/80 text-amber-800 dark:text-amber-200 font-bold border border-amber-300 dark:border-amber-700">
                          {th.badge}
                        </span>
                      )}
                    </div>
                    {isSelected && (
                      <div className="w-5 h-5 rounded-full bg-amber-500 text-white flex items-center justify-center shrink-0">
                        <Check className="w-3.5 h-3.5" />
                      </div>
                    )}
                  </div>

                  <p className="text-xs text-slate-600 dark:text-slate-300 leading-relaxed font-medium">
                    {th.description}
                  </p>
                </div>
              </div>
            );
          })}

          {/* Advanced Eye-Care Settings */}
          <div className="pt-2 space-y-2">
            <h4 className="text-xs font-bold text-slate-700 dark:text-slate-300 mb-2">
              خصائص متقدمة لحماية العين:
            </h4>

            {/* Dim Images */}
            <div className="flex items-center justify-between p-3 rounded-2xl bg-slate-50 dark:bg-slate-800/60 border border-slate-200 dark:border-slate-800">
              <div className="flex items-center gap-2.5">
                <Shield className="w-4 h-4 text-amber-500" />
                <div>
                  <span className="text-xs font-bold text-slate-800 dark:text-slate-200 block">
                    تعتيم الصور والمخططات الطبية الفاتحة
                  </span>
                  <span className="text-[10px] text-slate-500 dark:text-slate-400">
                    يمنع الوهج المفاجئ للرسوم البيضاء أثناء تصفح الملازم في الظلام
                  </span>
                </div>
              </div>
              <input
                type="checkbox"
                checked={dimImages}
                onChange={(e) => onToggleDimImages(e.target.checked)}
                className="w-5 h-5 accent-amber-500 rounded cursor-pointer"
              />
            </div>

            {/* 20-20-20 Eye Rest Rule */}
            <div className="flex items-center justify-between p-3 rounded-2xl bg-slate-50 dark:bg-slate-800/60 border border-slate-200 dark:border-slate-800">
              <div className="flex items-center gap-2.5">
                <Clock className="w-4 h-4 text-indigo-500" />
                <div>
                  <span className="text-xs font-bold text-slate-800 dark:text-slate-200 block">
                    قاعدة 20-20-20 لراحة العين الطبية
                  </span>
                  <span className="text-[10px] text-slate-500 dark:text-slate-400">
                    تذكير دوري بإراحة العين والنظر بعيداً 20 ثانية كل 20 دقيقة
                  </span>
                </div>
              </div>
              <input
                type="checkbox"
                checked={breakTimerActive}
                onChange={(e) => handleToggleBreakTimer(e.target.checked)}
                className="w-5 h-5 accent-indigo-500 rounded cursor-pointer"
              />
            </div>
          </div>
        </div>

        {/* Footer */}
        <div className="p-4 border-t border-slate-100 dark:border-slate-800 bg-slate-50 dark:bg-slate-900 flex items-center justify-between text-xs">
          <span className="text-slate-500">
            يتم حفظ إعدادات الرؤية تلقائياً على جهازك
          </span>
          <button
            onClick={onClose}
            className="px-5 py-2.5 bg-amber-500 hover:bg-amber-600 text-white font-bold rounded-xl transition-colors shadow-sm"
          >
            تطبيق وحفظ الإعدادات
          </button>
        </div>

      </div>
    </div>
  );
};

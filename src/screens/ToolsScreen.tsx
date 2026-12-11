import React from 'react';
import {
  Wrench,
  BookCheck,
  GraduationCap,
  Sparkles,
  Scissors,
  Image as ImageIcon,
  FileText,
  Languages,
  BookOpen,
  ChevronLeft,
  Brain,
  Layers,
  Target,
  ScanLine,
  DownloadCloud,
  HardDrive
} from 'lucide-react';

interface ToolsScreenProps {
  onNavigateTo: (screenKey: string, payload?: any) => void;
}

export const ToolsScreen: React.FC<ToolsScreenProps> = ({ onNavigateTo }) => {
  const tools = [
    {
      id: 'memory_manager',
      title: 'إدارة الذاكرة وتحرير الموارد (RAM & Cache)',
      description: 'مراقبة حية لاستهلاك الذاكرة، تحرير روابط الملفات المؤقتة، وتفريغ الكانفاس لتسريع ترجمة الملازم الكبيرة.',
      icon: HardDrive,
      accent: 'bg-emerald-600',
      category: 'إدارة الموارد'
    },
    {
      id: 'offline_models',
      title: 'نماذج الترجمة والمصطلحات الطبية أوفلاين',
      description: 'إدارة حزم الترجمة والمعاجم الطبية المتخصصة للعمل محلياً دون إنترنت.',
      icon: DownloadCloud,
      accent: 'bg-indigo-600',
      category: 'محرك محلي'
    },
    {
      id: 'ocr_scanner',
      title: 'التعرف الضوئي على الحروف (Medical OCR)',
      description: 'مسح الصور وملفات PDF الممسوحة ضوئياً واستخراج النصوص الإنجليزية والعربية مع مراجعة الكلمات.',
      icon: ScanLine,
      accent: 'bg-cyan-600',
      category: 'OCR أوفلاين'
    },
    {
      id: 'image_translate',
      title: 'ترجمة الصور بالأسهم التوضيحية',
      description: 'عرض معاني الكلمات فوق الصورة الأصلية مع خطوط ربط وأسهم تفاعلية قابلة للسحب.',
      icon: ImageIcon,
      accent: 'bg-sky-600',
      category: 'مخططات تشريحية'
    },
    {
      id: 'word_by_word',
      title: 'الترجمة التعليمية كلمة بكلمة',
      description: 'تفكيك الجملة الطبية كلمة بكلمة مع بيان نوع الكلمة وترجمتها السياقية والشرح العلمي.',
      icon: BookCheck,
      accent: 'bg-purple-600',
      category: 'تحليل تعليمي'
    },
    {
      id: 'lecture_explainer',
      title: 'اشرح لي المحاضرة والملزمة',
      description: 'تفكيك المحاضرة إلى محاور تعليمية وشرحها باللغة العربية مع أمثلة سريرية وأسئلة مراجعة.',
      icon: GraduationCap,
      accent: 'bg-amber-600',
      category: 'شرح متقدم'
    },
    {
      id: 'summarizer',
      title: 'لخّص لي الملزمة الطبية',
      description: 'ملخصات للمراجعة السريعة قبل الامتحان، استخراج المقارنات، التعريفات، والأسئلة المتوقعة.',
      icon: Sparkles,
      accent: 'bg-teal-600',
      category: 'مراجعة امتحانات'
    },
    {
      id: 'splitter',
      title: 'قسّم الملزمة والمحاضرة',
      description: 'تجزئة الملفات والكتب الضخمة إلى أجزاء صغيرة بحسب الصفحات أو الفصول لحماية الذاكرة.',
      icon: Scissors,
      accent: 'bg-cyan-700',
      category: 'تنظيم المذاكرة'
    },
    {
      id: 'document_translate',
      title: 'ترجمة ملفات PDF و Word',
      description: 'استيراد مستندات PDF و DOCX وعرضها في وضع تعليمي فقرة بفقرة مع التصدير.',
      icon: FileText,
      accent: 'bg-red-600',
      category: 'مستندات كاملة'
    },
    {
      id: 'translate',
      title: 'الترجمة الطبية الثنائية المباشرة',
      description: 'ترجمة فورية للنصوص الطبية من وإلى الإنجليزية مع النطق الصوتي واستخراج المصطلحات.',
      icon: Languages,
      accent: 'bg-blue-600',
      category: 'ترجمة فورية'
    },
    {
      id: 'quiz',
      title: 'اختبارات ذاتية سريرية (Quiz)',
      description: 'أسئلة متعددة الخيارات (MCQs) تغطي التخصصات الطبية مع شروحات سريرية فورية وإحصائيات.',
      icon: Brain,
      accent: 'bg-rose-600',
      category: 'اختبارات تفاعلية'
    },
    {
      id: 'flashcards',
      title: 'بطاقات الفلاش والمراجعة السريرية',
      description: 'نظام بطاقات الفلاش الذكي لقياس نسبة الإتقان وحفظ المصطلحات الطبية.',
      icon: Layers,
      accent: 'bg-violet-600',
      category: 'تكرار متباعد'
    },
    {
      id: 'dictionary',
      title: 'معجم حتّي والقاموس الطبي',
      description: 'قاعدة بيانات محلية عبر IndexedDB مع المفضلة والبحث الفوري والضغط المطوّل بدون إنترنت.',
      icon: BookOpen,
      accent: 'bg-purple-700',
      category: 'بدون إنترنت'
    },
    {
      id: 'study_planner',
      title: 'تنظيم وإحصائيات المذاكرة والمنبه',
      description: 'ساعات الاستذكار وسلسلة الالتزام، مؤقت البومودورو، منبه المذاكرة، وتتبع الامتحانات.',
      icon: Target,
      accent: 'bg-fuchsia-600',
      category: 'إحصائيات ومنبه'
    }
  ];

  return (
    <div className="pb-24 pt-5 px-4 sm:px-6 max-w-5xl mx-auto animate-fadeIn">
      {/* Header */}
      <div className="mb-6">
        <h2 className="text-xl font-extrabold text-slate-900 dark:text-white flex items-center gap-2">
          <Wrench className="w-5 h-5 text-sky-600 dark:text-sky-400" />
          <span>الأدوات التعليمية والطبية المتخصصة</span>
        </h2>
        <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">
          مجموعة أدوات متكاملة مصممة لدعم دراسة الطب والعلوم الصحية
        </p>
      </div>

      {/* Grid of Tools */}
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
        {tools.map(tool => {
          const Icon = tool.icon;
          return (
            <button
              key={tool.id}
              type="button"
              onClick={() => onNavigateTo(tool.id)}
              className="bg-white dark:bg-slate-900 rounded-2xl p-5 border border-slate-200 dark:border-slate-800 hover:border-sky-400 dark:hover:border-sky-600 hover:shadow-sm transition-all cursor-pointer flex items-start gap-4 group text-right w-full"
            >
              <div className={`p-3 rounded-xl ${tool.accent} text-white shrink-0`}>
                <Icon className="w-5 h-5" />
              </div>

              <div className="flex-1 min-w-0">
                <div className="flex items-center justify-between gap-2 mb-1">
                  <h3 className="text-sm font-bold text-slate-900 dark:text-white group-hover:text-sky-600 dark:group-hover:text-sky-400 transition-colors truncate">
                    {tool.title}
                  </h3>
                  <span className="text-[11px] font-semibold text-slate-500 dark:text-slate-400 shrink-0">
                    {tool.category}
                  </span>
                </div>
                <p className="text-xs text-slate-600 dark:text-slate-300 leading-relaxed">
                  {tool.description}
                </p>
                <div className="mt-3 flex items-center gap-1 text-xs font-bold text-sky-600 dark:text-sky-400">
                  <span>فتح الأداة</span>
                  <ChevronLeft className="w-3.5 h-3.5 group-hover:-translate-x-0.5 transition-transform" />
                </div>
              </div>
            </button>
          );
        })}
      </div>
    </div>
  );
};

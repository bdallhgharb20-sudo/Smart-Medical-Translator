import React, { useState, useEffect, useRef } from 'react';
import {
  Brain,
  Calendar,
  Clock,
  Flame,
  CheckCircle2,
  Circle,
  Plus,
  Trash2,
  Bell,
  Play,
  Pause,
  RotateCcw,
  Sparkles,
  Trophy,
  Target,
  BookOpen,
  Layers,
  ChevronLeft,
  ChevronRight,
  AlarmClock,
  Eye,
  Check,
  AlertCircle,
  FolderPlus
} from 'lucide-react';
import { studyStatsService, StudyGoal, StudyReminderConfig, StudySessionLog } from '../core/study/StudyStatsService';
import { dictionaryService } from '../core/dictionary/DictionaryService';
import { libraryStorage } from '../core/storage/LibraryStorage';
import { SupportChannels } from '../components/SupportChannels';

interface StudyPlannerScreenProps {
  onNavigateTo: (screenKey: string, payload?: any) => void;
  initialTab?: 'analytics' | 'organization' | 'reminders';
}

export const StudyPlannerScreen: React.FC<StudyPlannerScreenProps> = ({
  onNavigateTo,
  initialTab = 'analytics'
}) => {
  const [activeTab, setActiveTab] = useState<'analytics' | 'organization' | 'reminders'>(initialTab);

  useEffect(() => {
    if (initialTab) {
      setActiveTab(initialTab);
    }
  }, [initialTab]);

  // Stats state
  const [totalMinutes, setTotalMinutes] = useState<number>(studyStatsService.getTotalMinutesStudied());
  const [streakDays, setStreakDays] = useState<number>(studyStatsService.getStreakDays());
  const [sessions, setSessions] = useState<StudySessionLog[]>(studyStatsService.getSessions());
  const [goals, setGoals] = useState<StudyGoal[]>(studyStatsService.getGoals());
  const [reminderConfig, setReminderConfig] = useState<StudyReminderConfig>(studyStatsService.getReminderConfig());

  // Flashcards mastery from localStorage
  const [masteryData, setMasteryData] = useState<{ mastered: number; needsReview: number }>({ mastered: 0, needsReview: 0 });

  // Pomodoro Timer state
  const [pomodoroMinutes, setPomodoroMinutes] = useState<number>(25);
  const [pomodoroSecondsLeft, setPomodoroSecondsLeft] = useState<number>(25 * 60);
  const [isTimerRunning, setIsTimerRunning] = useState<boolean>(false);
  const [timerMode, setTimerMode] = useState<'focus' | 'break'>('focus');
  const [pomodoroToast, setPomodoroToast] = useState<string>('');
  const timerIntervalRef = useRef<any>(null);

  // New Goal modal
  const [showAddGoalModal, setShowAddGoalModal] = useState<boolean>(false);
  const [newGoalTitle, setNewGoalTitle] = useState<string>('');
  const [newGoalTarget, setNewGoalTarget] = useState<number>(10);
  const [newGoalUnit, setNewGoalUnit] = useState<string>('مصطلح');

  // New Exam modal
  const [showAddExamModal, setShowAddExamModal] = useState<boolean>(false);
  const [newExamSubject, setNewExamSubject] = useState<string>('');
  const [newExamDate, setNewExamDate] = useState<string>('');
  const [newExamNotes, setNewExamNotes] = useState<string>('');

  // Notification feedback
  const [notificationSuccessMsg, setNotificationSuccessMsg] = useState<string>('');

  useEffect(() => {
    const unsub = studyStatsService.subscribe(() => {
      setTotalMinutes(studyStatsService.getTotalMinutesStudied());
      setStreakDays(studyStatsService.getStreakDays());
      setSessions([...studyStatsService.getSessions()]);
      setGoals([...studyStatsService.getGoals()]);
      setReminderConfig({ ...studyStatsService.getReminderConfig() });
    });

    // Read flashcards mastery from localStorage
    try {
      const saved = localStorage.getItem('smt_flashcards_mastery');
      if (saved) {
        const parsed = JSON.parse(saved);
        const vals = Object.values(parsed);
        const m = vals.filter(v => v === 'mastered').length;
        const r = vals.filter(v => v === 'needs_review').length;
        setMasteryData({ mastered: m, needsReview: r });
      }
    } catch (e) {
      console.warn(e);
    }

    return () => {
      unsub();
      if (timerIntervalRef.current) clearInterval(timerIntervalRef.current);
    };
  }, []);

  // Pomodoro countdown effect
  useEffect(() => {
    if (isTimerRunning) {
      timerIntervalRef.current = setInterval(() => {
        setPomodoroSecondsLeft(prev => {
          if (prev <= 1) {
            clearInterval(timerIntervalRef.current);
            setIsTimerRunning(false);
            handlePomodoroComplete();
            return 0;
          }
          return prev - 1;
        });
      }, 1000);
    } else {
      if (timerIntervalRef.current) clearInterval(timerIntervalRef.current);
    }

    return () => {
      if (timerIntervalRef.current) clearInterval(timerIntervalRef.current);
    };
  }, [isTimerRunning, timerMode]);

  const handlePomodoroComplete = () => {
    // Play gentle chime
    if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
      const u = new SpeechSynthesisUtterance(timerMode === 'focus' ? 'اكتملت جلسة التركيز! حان وقت راحة العين' : 'انتهت الاستراحة! لنستعد للجلسة التالية');
      u.lang = 'ar-SA';
      window.speechSynthesis.speak(u);
    }

    if (timerMode === 'focus') {
      studyStatsService.logStudySession(pomodoroMinutes, 'general', 'جلسة تركيز بومودورو مكتملة');
      setPomodoroToast(`🎉 أحسنت! اكتملت جلسة المذاكرة والتركيز (${pomodoroMinutes} دقيقة) وتمت إضافتها لإحصائياتك.`);
      setTimeout(() => setPomodoroToast(''), 6000);
      setTimerMode('break');
      setPomodoroSecondsLeft(5 * 60);
    } else {
      setTimerMode('focus');
      setPomodoroSecondsLeft(pomodoroMinutes * 60);
    }
  };

  const handleStartTimer = () => setIsTimerRunning(true);
  const handlePauseTimer = () => setIsTimerRunning(false);
  const handleResetTimer = (mins: number = pomodoroMinutes) => {
    setIsTimerRunning(false);
    setPomodoroMinutes(mins);
    setPomodoroSecondsLeft(mins * 60);
    setTimerMode('focus');
  };

  const formatSeconds = (sec: number) => {
    const m = Math.floor(sec / 60);
    const s = sec % 60;
    return `${m < 10 ? '0' : ''}${m}:${s < 10 ? '0' : ''}${s}`;
  };

  const handleAddGoalSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!newGoalTitle.trim()) return;
    studyStatsService.addGoal(newGoalTitle.trim(), newGoalTarget, newGoalUnit);
    setNewGoalTitle('');
    setShowAddGoalModal(false);
  };

  const handleAddExamSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!newExamSubject.trim() || !newExamDate) return;
    studyStatsService.addExam(newExamSubject.trim(), newExamDate, newExamNotes.trim());
    setNewExamSubject('');
    setNewExamDate('');
    setNewExamNotes('');
    setShowAddExamModal(false);
  };

  const handleTestNotification = () => {
    if ('Notification' in window) {
      if (Notification.permission === 'granted') {
        new Notification('تذكير المترجم الطبي الذكي 🩺', {
          body: 'حان موعد مراجعة بطاقات الفلاش السريرية! حافظ على سلسلة التزامك اليومية 🔥',
          icon: '/favicon.ico'
        });
        setNotificationSuccessMsg('تم إرسال إشعار التذكير إلى نظام التشغيل بنجاح!');
      } else if (Notification.permission !== 'denied') {
        Notification.requestPermission().then(perm => {
          if (perm === 'granted') {
            new Notification('المترجم الطبي الذكي 🩺', {
              body: 'تم تفعيل التنبيهات بنجاح!'
            });
            setNotificationSuccessMsg('تم تفعيل وإرسال إشعار التجربة بنجاح!');
          }
        });
      } else {
        setNotificationSuccessMsg('يرجى تفعيل صلاحية الإشعارات من إعدادات المتصفح.');
      }
    } else {
      setNotificationSuccessMsg('تم إرسال تنبيه محلي داخل التطبيق (صوتي ومرئي).');
    }
    setTimeout(() => setNotificationSuccessMsg(''), 4000);
  };

  const totalTermsCount = dictionaryService.getAllTerms().length;
  const libraryFilesCount = libraryStorage.getItems().length;
  const hours = Math.floor(totalMinutes / 60);
  const remainingMins = totalMinutes % 60;

  // Calculate days left for exam
  const calculateDaysLeft = (targetDateStr: string) => {
    const today = new Date();
    today.setHours(0, 0, 0, 0);
    const target = new Date(targetDateStr);
    target.setHours(0, 0, 0, 0);
    const diff = Math.round((target.getTime() - today.getTime()) / (1000 * 60 * 60 * 24));
    return diff;
  };

  return (
    <div className="pb-24 pt-4 px-3 sm:px-6 max-w-5xl mx-auto animate-fadeIn text-right">
      
      {/* Top Hero Banner */}
      <div className="bg-gradient-to-r from-indigo-700 via-violet-700 to-purple-800 rounded-3xl p-6 sm:p-8 text-white shadow-xl shadow-indigo-600/10 mb-6 relative overflow-hidden">
        <div className="relative z-10 flex flex-col md:flex-row md:items-center justify-between gap-6">
          <div>
            <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-white/20 backdrop-blur-md text-white text-xs font-bold mb-3">
              <Brain className="w-4 h-4 text-amber-300" />
              <span>لوحة تنظيم وإحصائيات المذاكرة السريرية</span>
            </div>
            <h1 className="text-xl sm:text-3xl font-black mb-2">
              تتبع إنجازك الأكاديمي، نظّم وقتك، وحافظ على عزيمتك
            </h1>
            <p className="text-xs sm:text-sm text-indigo-100 max-w-xl leading-relaxed">
              إحصائيات دقيقة لجلسات الاستذكار، مؤقت بومودورو لحماية العين، تنبيهات دورية للمراجعة المتباعدة، وجداول مهام امتحانية مخصصة لطلاب الطب.
            </p>
          </div>

          {/* Quick Streak & Time Highlights */}
          <div className="flex items-center gap-3 shrink-0">
            <div className="p-3.5 bg-white/10 backdrop-blur-md rounded-2xl border border-white/20 text-center min-w-[90px]">
              <div className="flex items-center justify-center gap-1 text-amber-300 mb-0.5">
                <Flame className="w-5 h-5 fill-amber-400 text-amber-400 animate-pulse" />
                <span className="text-2xl font-black">{streakDays}</span>
              </div>
              <span className="text-[11px] text-indigo-100 font-bold block">أيام التزام متتالية</span>
            </div>

            <div className="p-3.5 bg-white/10 backdrop-blur-md rounded-2xl border border-white/20 text-center min-w-[100px]">
              <div className="flex items-center justify-center gap-1 text-sky-200 mb-0.5">
                <Clock className="w-5 h-5" />
                <span className="text-xl font-black">{hours}س {remainingMins}د</span>
              </div>
              <span className="text-[11px] text-indigo-100 font-bold block">إجمالي وقت المذاكرة</span>
            </div>
          </div>
        </div>

        <div className="absolute left-[-30px] bottom-[-30px] w-48 h-48 bg-white/10 rounded-full blur-2xl pointer-events-none" />
      </div>

      {/* Navigation Tabs (3 Main Sections) */}
      <div className="flex bg-white dark:bg-slate-900 p-1.5 rounded-2xl border border-slate-200 dark:border-slate-800 mb-6 shadow-xs gap-1">
        <button
          onClick={() => setActiveTab('analytics')}
          className={`flex-1 py-3 px-3 rounded-xl font-extrabold text-xs sm:text-sm transition-all flex items-center justify-center gap-2 ${
            activeTab === 'analytics'
              ? 'bg-violet-600 text-white shadow-md shadow-violet-600/20'
              : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
          }`}
        >
          <Trophy className="w-4 h-4" />
          <span>احصائيات المذاكرة</span>
        </button>

        <button
          onClick={() => setActiveTab('organization')}
          className={`flex-1 py-3 px-3 rounded-xl font-extrabold text-xs sm:text-sm transition-all flex items-center justify-center gap-2 ${
            activeTab === 'organization'
              ? 'bg-violet-600 text-white shadow-md shadow-violet-600/20'
              : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
          }`}
        >
          <Target className="w-4 h-4" />
          <span>تنظيم المذاكرة والمؤقت</span>
        </button>

        <button
          onClick={() => setActiveTab('reminders')}
          className={`flex-1 py-3 px-3 rounded-xl font-extrabold text-xs sm:text-sm transition-all flex items-center justify-center gap-2 ${
            activeTab === 'reminders'
              ? 'bg-violet-600 text-white shadow-md shadow-violet-600/20'
              : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
          }`}
        >
          <Bell className="w-4 h-4" />
          <span>تذكير ومنبه المذاكرة</span>
        </button>
      </div>

      {/* ============================================================ */}
      {/* TAB 1: احصائيات المذاكرة (Study Analytics)                    */}
      {/* ============================================================ */}
      {activeTab === 'analytics' && (
        <div className="space-y-6 animate-fadeIn">
          
          {/* Key Metric Cards */}
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3.5">
            <div className="bg-white dark:bg-slate-900 rounded-2xl p-4 border border-slate-200 dark:border-slate-800 shadow-xs">
              <span className="text-[11px] text-slate-400 font-bold block mb-1">المصطلحات المتقنة:</span>
              <span className="text-2xl font-black text-emerald-600">{masteryData.mastered}</span>
              <span className="text-[10px] text-slate-400 block mt-1">من إجمالي {totalTermsCount} مصطلح</span>
            </div>

            <div className="bg-white dark:bg-slate-900 rounded-2xl p-4 border border-slate-200 dark:border-slate-800 shadow-xs">
              <span className="text-[11px] text-slate-400 font-bold block mb-1">تحتاج مراجعة:</span>
              <span className="text-2xl font-black text-amber-500">{masteryData.needsReview}</span>
              <span className="text-[10px] text-slate-400 block mt-1">تكرار متباعد للبطاقات</span>
            </div>

            <div className="bg-white dark:bg-slate-900 rounded-2xl p-4 border border-slate-200 dark:border-slate-800 shadow-xs">
              <span className="text-[11px] text-slate-400 font-bold block mb-1">الملازم والملفات:</span>
              <span className="text-2xl font-black text-indigo-600">{libraryFilesCount}</span>
              <span className="text-[10px] text-slate-400 block mt-1">في مكتبتك الطبية</span>
            </div>

            <div className="bg-white dark:bg-slate-900 rounded-2xl p-4 border border-slate-200 dark:border-slate-800 shadow-xs">
              <span className="text-[11px] text-slate-400 font-bold block mb-1">أيام الالتزام:</span>
              <span className="text-2xl font-black text-rose-500">{streakDays} أيام 🔥</span>
              <span className="text-[10px] text-slate-400 block mt-1">تتابع دراسي نشط</span>
            </div>
          </div>

          {/* Clinical Mastery & Milestones */}
          <div className="bg-white dark:bg-slate-900 rounded-3xl p-6 border border-slate-200 dark:border-slate-800 shadow-xs">
            <h3 className="text-sm font-extrabold text-slate-900 dark:text-white mb-4 flex items-center gap-2">
              <Trophy className="w-4 h-4 text-amber-500" />
              <span>شارات الإنجاز والتميز السريري (Milestones)</span>
            </h3>

            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
              <div className="p-3.5 rounded-2xl bg-amber-50/70 dark:bg-amber-950/30 border border-amber-200 dark:border-amber-900 flex items-center gap-3">
                <div className="p-2.5 rounded-xl bg-amber-500 text-white shrink-0">
                  <Flame className="w-5 h-5" />
                </div>
                <div>
                  <span className="text-xs font-bold text-slate-900 dark:text-white block">طبيب ملتزم</span>
                  <span className="text-[10px] text-slate-500 dark:text-slate-400">سلسلة استذكار متتالية</span>
                </div>
              </div>

              <div className="p-3.5 rounded-2xl bg-emerald-50/70 dark:bg-emerald-950/30 border border-emerald-200 dark:border-emerald-900 flex items-center gap-3">
                <div className="p-2.5 rounded-xl bg-emerald-500 text-white shrink-0">
                  <CheckCircle2 className="w-5 h-5" />
                </div>
                <div>
                  <span className="text-xs font-bold text-slate-900 dark:text-white block">خبير المصطلحات</span>
                  <span className="text-[10px] text-slate-500 dark:text-slate-400">إتقان مصطلحات Flashcards</span>
                </div>
              </div>

              <div className="p-3.5 rounded-2xl bg-indigo-50/70 dark:bg-indigo-950/30 border border-indigo-200 dark:border-indigo-900 flex items-center gap-3">
                <div className="p-2.5 rounded-xl bg-indigo-500 text-white shrink-0">
                  <Brain className="w-5 h-5" />
                </div>
                <div>
                  <span className="text-xs font-bold text-slate-900 dark:text-white block">عبقري الاختبارات</span>
                  <span className="text-[10px] text-slate-500 dark:text-slate-400">إتمام اختبارات MCQs بنجاح</span>
                </div>
              </div>

              <div className="p-3.5 rounded-2xl bg-purple-50/70 dark:bg-purple-950/30 border border-purple-200 dark:border-purple-900 flex items-center gap-3">
                <div className="p-2.5 rounded-xl bg-purple-500 text-white shrink-0">
                  <Eye className="w-5 h-5" />
                </div>
                <div>
                  <span className="text-xs font-bold text-slate-900 dark:text-white block">حارس المناوبات</span>
                  <span className="text-[10px] text-slate-500 dark:text-slate-400">المذاكرة بالوضع الليلي الدافئ</span>
                </div>
              </div>
            </div>
          </div>

          {/* Recent Study Sessions Log */}
          <div className="bg-white dark:bg-slate-900 rounded-3xl p-6 border border-slate-200 dark:border-slate-800 shadow-xs">
            <h3 className="text-sm font-extrabold text-slate-900 dark:text-white mb-3 flex items-center gap-2">
              <Clock className="w-4 h-4 text-violet-600" />
              <span>سجل الجلسات والمذاكرات الأخيرة:</span>
            </h3>

            {sessions.length > 0 ? (
              <div className="space-y-2.5 max-h-60 overflow-y-auto pr-1">
                {sessions.map(s => (
                  <div
                    key={s.id}
                    className="p-3 rounded-2xl bg-slate-50 dark:bg-slate-800/60 border border-slate-100 dark:border-slate-800 flex items-center justify-between text-xs"
                  >
                    <div className="flex items-center gap-2.5">
                      <div className="p-2 rounded-xl bg-violet-100 dark:bg-violet-950 text-violet-600">
                        <Clock className="w-3.5 h-3.5" />
                      </div>
                      <div>
                        <span className="font-bold text-slate-800 dark:text-slate-200 block">
                          {s.details || 'جلسة استذكار سريري'}
                        </span>
                        <span className="text-[10px] text-slate-400">{s.date}</span>
                      </div>
                    </div>
                    <span className="px-3 py-1 bg-violet-50 dark:bg-violet-950/80 text-violet-700 dark:text-violet-300 font-bold rounded-xl border border-violet-200 dark:border-violet-900">
                      +{s.durationMinutes} دقيقة
                    </span>
                  </div>
                ))}
              </div>
            ) : (
              <p className="text-xs text-slate-400 py-3 italic">
                لم تسجل جلسات بعد. ابدأ تشغيل مؤقت التركيز أو أتمم اختباراً سريرياً لتسجيل نشاطك!
              </p>
            )}
          </div>
        </div>
      )}

      {/* ============================================================ */}
      {/* TAB 2: تنظيم المذاكرة والمؤقت (Study Organization & Pomodoro) */}
      {/* ============================================================ */}
      {activeTab === 'organization' && (
        <div className="space-y-6 animate-fadeIn">
          
          {/* Pomodoro Focus Timer Card */}
          <div className="bg-white dark:bg-slate-900 rounded-3xl p-6 sm:p-8 border border-slate-200 dark:border-slate-800 shadow-md text-center">
            {pomodoroToast && (
              <div className="mb-4 p-3 bg-emerald-50 dark:bg-emerald-950/60 border border-emerald-300 dark:border-emerald-800 rounded-2xl text-xs font-bold text-emerald-800 dark:text-emerald-200 animate-fadeIn">
                {pomodoroToast}
              </div>
            )}

            <div className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-violet-50 dark:bg-violet-950 text-violet-700 dark:text-violet-300 text-xs font-bold mb-3 border border-violet-200 dark:border-violet-900">
              <AlarmClock className="w-3.5 h-3.5 text-violet-600" />
              <span>مؤقت التركيز السريري (Clinical Focus Timer)</span>
            </div>

            <div className="text-4xl sm:text-6xl font-black text-slate-900 dark:text-white font-mono tracking-tight my-4">
              {formatSeconds(pomodoroSecondsLeft)}
            </div>

            <p className="text-xs text-slate-500 dark:text-slate-400 mb-6">
              {timerMode === 'focus' ? '🎯 وضع التركيز والاستذكار الطبي' : '☕ وضع استراحة العين والراحة'}
            </p>

            {/* Timer Controls */}
            <div className="flex items-center justify-center gap-3 mb-6">
              {!isTimerRunning ? (
                <button
                  onClick={handleStartTimer}
                  className="px-6 py-3 bg-violet-600 hover:bg-violet-700 text-white rounded-2xl font-bold text-xs sm:text-sm flex items-center gap-2 shadow-lg shadow-violet-600/25 transition-all"
                >
                  <Play className="w-4 h-4 fill-white" />
                  <span>بدء جلسة التركيز</span>
                </button>
              ) : (
                <button
                  onClick={handlePauseTimer}
                  className="px-6 py-3 bg-amber-500 hover:bg-amber-600 text-white rounded-2xl font-bold text-xs sm:text-sm flex items-center gap-2 shadow-lg shadow-amber-500/25 transition-all"
                >
                  <Pause className="w-4 h-4 fill-white" />
                  <span>إيقاف مؤقت</span>
                </button>
              )}

              <button
                onClick={() => handleResetTimer(25)}
                className="p-3 bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 text-slate-700 dark:text-slate-300 rounded-2xl font-bold text-xs transition-colors"
                title="إعادة التعيين"
              >
                <RotateCcw className="w-4 h-4" />
              </button>
            </div>

            {/* Duration presets */}
            <div className="flex items-center justify-center gap-2 pt-4 border-t border-slate-100 dark:border-slate-800 text-xs">
              <span className="text-slate-400 font-bold">مدة الجلسة:</span>
              {[15, 25, 45, 60].map(m => (
                <button
                  key={m}
                  onClick={() => handleResetTimer(m)}
                  className={`px-3 py-1.5 rounded-xl font-bold border transition-all ${
                    pomodoroMinutes === m && !isTimerRunning
                      ? 'bg-violet-600 text-white border-violet-600'
                      : 'bg-slate-50 dark:bg-slate-800 border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-300'
                  }`}
                >
                  {m} دقيقة
                </button>
              ))}
            </div>
          </div>

          {/* Daily Goals Checklist Card */}
          <div className="bg-white dark:bg-slate-900 rounded-3xl p-6 border border-slate-200 dark:border-slate-800 shadow-xs">
            <div className="flex items-center justify-between mb-4">
              <div>
                <h3 className="text-sm font-extrabold text-slate-900 dark:text-white flex items-center gap-2">
                  <Target className="w-4 h-4 text-violet-600" />
                  <span>أهداف المذاكرة اليومية (Daily Clinical Goals)</span>
                </h3>
                <p className="text-[11px] text-slate-400 mt-0.5">
                  قائمة مهام استذكار يومية لترسيخ الالتزام بالمقررات
                </p>
              </div>

              <button
                onClick={() => setShowAddGoalModal(true)}
                className="px-3 py-1.5 bg-violet-50 dark:bg-violet-950 text-violet-700 dark:text-violet-300 rounded-xl font-bold text-xs border border-violet-200 dark:border-violet-900 hover:bg-violet-100 flex items-center gap-1.5 transition-colors"
              >
                <Plus className="w-3.5 h-3.5" />
                <span>إضافة هدف</span>
              </button>
            </div>

            <div className="space-y-3">
              {goals.map(g => (
                <div
                  key={g.id}
                  className={`p-4 rounded-2xl border transition-all flex items-center justify-between gap-3 ${
                    g.completed
                      ? 'bg-emerald-50/50 dark:bg-emerald-950/20 border-emerald-300 dark:border-emerald-800'
                      : 'bg-slate-50 dark:bg-slate-800/60 border-slate-200 dark:border-slate-800'
                  }`}
                >
                  <div className="flex items-center gap-3">
                    <button
                      onClick={() => studyStatsService.toggleGoalCompleted(g.id)}
                      className="text-slate-400 hover:text-emerald-600 transition-colors"
                    >
                      {g.completed ? (
                        <CheckCircle2 className="w-5 h-5 text-emerald-600 fill-emerald-100 dark:fill-emerald-950" />
                      ) : (
                        <Circle className="w-5 h-5 text-slate-400" />
                      )}
                    </button>
                    <div>
                      <span className={`text-xs sm:text-sm font-bold block ${g.completed ? 'line-through text-slate-400' : 'text-slate-900 dark:text-white'}`}>
                        {g.title}
                      </span>
                      <span className="text-[11px] text-slate-400">
                        التقدم: {g.currentCount} من {g.targetCount} {g.unit}
                      </span>
                    </div>
                  </div>

                  <div className="flex items-center gap-2">
                    {!g.completed && (
                      <div className="flex items-center gap-1">
                        <button
                          onClick={() => studyStatsService.updateGoalProgress(g.id, 1)}
                          className="px-2 py-1 bg-white dark:bg-slate-700 border border-slate-200 dark:border-slate-600 rounded-lg text-xs font-bold text-violet-600"
                        >
                          +1
                        </button>
                      </div>
                    )}
                    <button
                      onClick={() => studyStatsService.deleteGoal(g.id)}
                      className="p-1.5 text-slate-400 hover:text-red-500 rounded-lg"
                      title="حذف الهدف"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>
              ))}
            </div>
          </div>

          {/* Suggested Weekly Medical Schedule */}
          <div className="bg-white dark:bg-slate-900 rounded-3xl p-6 border border-slate-200 dark:border-slate-800 shadow-xs">
            <h3 className="text-sm font-extrabold text-slate-900 dark:text-white mb-3 flex items-center gap-2">
              <Calendar className="w-4 h-4 text-indigo-500" />
              <span>جدول المذاكرة الأسبوعي المقترح لطلاب الطب:</span>
            </h3>

            <div className="grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-7 gap-2 text-center text-xs">
              {[
                { day: 'السبت', subject: 'الباطنة والقلب', color: 'border-red-200 bg-red-50/50 dark:bg-red-950/20 text-red-700 dark:text-red-300' },
                { day: 'الأحد', subject: 'الجراحة العامة', color: 'border-blue-200 bg-blue-50/50 dark:bg-blue-950/20 text-blue-700 dark:text-blue-300' },
                { day: 'الإثنين', subject: 'طب الأطفال', color: 'border-amber-200 bg-amber-50/50 dark:bg-amber-950/20 text-amber-700 dark:text-amber-300' },
                { day: 'الثلاثاء', subject: 'النساء والتوليد', color: 'border-pink-200 bg-pink-50/50 dark:bg-pink-950/20 text-pink-700 dark:text-pink-300' },
                { day: 'الأربعاء', subject: 'الأدوية والفارما', color: 'border-emerald-200 bg-emerald-50/50 dark:bg-emerald-950/20 text-emerald-700 dark:text-emerald-300' },
                { day: 'الخميس', subject: 'التشريح والأجنة', color: 'border-purple-200 bg-purple-50/50 dark:bg-purple-950/20 text-purple-700 dark:text-purple-300' },
                { day: 'الجمعة', subject: 'اختبارات ومراجعة', color: 'border-violet-300 bg-violet-50 dark:bg-violet-950/40 text-violet-700 dark:text-violet-300 font-extrabold' }
              ].map(s => (
                <div key={s.day} className={`p-2.5 rounded-2xl border ${s.color}`}>
                  <span className="font-black block mb-0.5">{s.day}</span>
                  <span className="text-[10px] block opacity-90">{s.subject}</span>
                </div>
              ))}
            </div>
          </div>
        </div>
      )}

      {/* ============================================================ */}
      {/* TAB 3: تذكير ومنبه المذاكرة (Reminders & Alerts)             */}
      {/* ============================================================ */}
      {activeTab === 'reminders' && (
        <div className="space-y-6 animate-fadeIn">
          
          {/* Notifications Success Badge */}
          {notificationSuccessMsg && (
            <div className="p-3 bg-emerald-50 dark:bg-emerald-950/60 border border-emerald-300 dark:border-emerald-800 rounded-2xl text-xs font-bold text-emerald-700 dark:text-emerald-300 flex items-center gap-2 animate-fadeIn">
              <Check className="w-4 h-4 text-emerald-600" />
              <span>{notificationSuccessMsg}</span>
            </div>
          )}

          {/* Daily Reminder Controls */}
          <div className="bg-white dark:bg-slate-900 rounded-3xl p-6 border border-slate-200 dark:border-slate-800 shadow-xs space-y-4">
            <div className="flex items-center justify-between pb-3 border-b border-slate-100 dark:border-slate-800">
              <div className="flex items-center gap-3">
                <div className="p-2.5 rounded-2xl bg-violet-100 dark:bg-violet-950 text-violet-600">
                  <AlarmClock className="w-5 h-5" />
                </div>
                <div>
                  <span className="text-xs sm:text-sm font-extrabold text-slate-900 dark:text-white block">
                    منبه وتذكير المذاكرة اليومي
                  </span>
                  <span className="text-[11px] text-slate-400">
                    تنبيه يومي هادئ في الوقت المفضل لتثبيت عادة الاستذكار
                  </span>
                </div>
              </div>

              <input
                type="checkbox"
                checked={reminderConfig.dailyReminderEnabled}
                onChange={(e) => studyStatsService.updateReminderConfig({ dailyReminderEnabled: e.target.checked })}
                className="w-5 h-5 accent-violet-600 rounded cursor-pointer"
              />
            </div>

            {reminderConfig.dailyReminderEnabled && (
              <div className="flex items-center justify-between p-3 rounded-2xl bg-slate-50 dark:bg-slate-800/60 border border-slate-200 dark:border-slate-700">
                <span className="text-xs font-bold text-slate-700 dark:text-slate-300">
                  حدد وقت التذكير اليومي:
                </span>
                <input
                  type="time"
                  value={reminderConfig.dailyReminderTime}
                  onChange={(e) => studyStatsService.updateReminderConfig({ dailyReminderTime: e.target.value })}
                  className="px-3 py-1.5 bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-600 rounded-xl text-xs font-bold outline-none"
                />
              </div>
            )}

            {/* Spaced repetition review reminder */}
            <div className="flex items-center justify-between pt-2">
              <div className="flex items-center gap-3">
                <div className="p-2.5 rounded-2xl bg-amber-100 dark:bg-amber-950 text-amber-600">
                  <Layers className="w-5 h-5" />
                </div>
                <div>
                  <span className="text-xs font-extrabold text-slate-900 dark:text-white block">
                    تذكير البطاقات المحتاجة لمراجعة (Spaced Repetition)
                  </span>
                  <span className="text-[11px] text-slate-400">
                    تنبيه تلقائي عند وجود مصطلحات تحتاج لتكرار متباعد ({masteryData.needsReview} مصطلح حالياً)
                  </span>
                </div>
              </div>

              <input
                type="checkbox"
                checked={reminderConfig.spacedReviewReminder}
                onChange={(e) => studyStatsService.updateReminderConfig({ spacedReviewReminder: e.target.checked })}
                className="w-5 h-5 accent-amber-500 rounded cursor-pointer"
              />
            </div>

            {/* Test Notification Button */}
            <div className="pt-3 border-t border-slate-100 dark:border-slate-800 flex justify-end">
              <button
                type="button"
                onClick={handleTestNotification}
                className="px-4 py-2 bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 text-slate-700 dark:text-slate-300 rounded-xl font-bold text-xs flex items-center gap-1.5 transition-colors"
              >
                <Bell className="w-3.5 h-3.5 text-violet-600" />
                <span>تجربة إشعار التذكير الآن</span>
              </button>
            </div>
          </div>

          {/* Upcoming Exams & Clinical Rotations Countdown */}
          <div className="bg-white dark:bg-slate-900 rounded-3xl p-6 border border-slate-200 dark:border-slate-800 shadow-xs">
            <div className="flex items-center justify-between mb-4">
              <div>
                <h3 className="text-sm font-extrabold text-slate-900 dark:text-white flex items-center gap-2">
                  <Calendar className="w-4 h-4 text-rose-500" />
                  <span>مواعيد الاختبارات والمناوبات القادمة (Exams Tracker)</span>
                </h3>
                <p className="text-[11px] text-slate-400 mt-0.5">
                  تتبع العد التنازلي لمواعيد امتحانات الفاينل والمناوبات السريرية
                </p>
              </div>

              <button
                onClick={() => setShowAddExamModal(true)}
                className="px-3 py-1.5 bg-rose-50 dark:bg-rose-950 text-rose-700 dark:text-rose-300 rounded-xl font-bold text-xs border border-rose-200 dark:border-rose-900 hover:bg-rose-100 flex items-center gap-1.5 transition-colors"
              >
                <Plus className="w-3.5 h-3.5" />
                <span>إضافة اختبار / مناوبة</span>
              </button>
            </div>

            <div className="space-y-3">
              {reminderConfig.upcomingExams.map(ex => {
                const daysLeft = calculateDaysLeft(ex.date);
                return (
                  <div
                    key={ex.id}
                    className="p-4 rounded-2xl bg-slate-50 dark:bg-slate-800/60 border border-slate-200 dark:border-slate-800 flex items-center justify-between gap-3 text-xs"
                  >
                    <div>
                      <span className="font-extrabold text-slate-900 dark:text-white block text-sm mb-0.5">
                        {ex.subject}
                      </span>
                      <span className="text-[11px] text-slate-400 block">
                        التاريخ: {ex.date} {ex.notes ? `• ${ex.notes}` : ''}
                      </span>
                    </div>

                    <div className="flex items-center gap-3 shrink-0">
                      <span
                        className={`px-3 py-1.5 rounded-xl font-black text-xs border ${
                          daysLeft <= 3
                            ? 'bg-rose-50 dark:bg-rose-950 text-rose-600 border-rose-200 dark:border-rose-900 animate-pulse'
                            : 'bg-indigo-50 dark:bg-indigo-950 text-indigo-600 border-indigo-200 dark:border-indigo-900'
                        }`}
                      >
                        {daysLeft > 0 ? `متبقي ${daysLeft} أيام` : daysLeft === 0 ? 'اليوم!' : 'مكتمل'}
                      </span>

                      <button
                        onClick={() => studyStatsService.deleteExam(ex.id)}
                        className="p-1.5 text-slate-400 hover:text-red-500 rounded-lg"
                        title="حذف الموعد"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        </div>
      )}

      {/* Support & Direct Channels */}
      <SupportChannels className="mt-8" />

      {/* Add Goal Modal */}
      {showAddGoalModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/70 backdrop-blur-xs">
          <div className="bg-white dark:bg-slate-900 rounded-3xl max-w-md w-full p-6 shadow-2xl border border-slate-200 dark:border-slate-800 text-right">
            <h3 className="text-sm font-bold text-slate-900 dark:text-white mb-4">
              إضافة هدف مذاكرة جديد
            </h3>
            <form onSubmit={handleAddGoalSubmit} className="space-y-3 text-xs">
              <div>
                <label className="block font-bold text-slate-500 mb-1">اسم المهمة أو الهدف:</label>
                <input
                  type="text"
                  required
                  value={newGoalTitle}
                  onChange={(e) => setNewGoalTitle(e.target.value)}
                  placeholder="مثال: مراجعة 30 بطاقة فارماكولوجي..."
                  className="w-full px-3 py-2 bg-slate-50 dark:bg-slate-800 rounded-xl border border-slate-200 dark:border-slate-700 outline-none"
                />
              </div>

              <div className="grid grid-cols-2 gap-2">
                <div>
                  <label className="block font-bold text-slate-500 mb-1">العدد المطلوب:</label>
                  <input
                    type="number"
                    min="1"
                    required
                    value={newGoalTarget}
                    onChange={(e) => setNewGoalTarget(parseInt(e.target.value, 10) || 1)}
                    className="w-full px-3 py-2 bg-slate-50 dark:bg-slate-800 rounded-xl border border-slate-200 dark:border-slate-700 outline-none"
                  />
                </div>
                <div>
                  <label className="block font-bold text-slate-500 mb-1">الوحدة:</label>
                  <input
                    type="text"
                    required
                    value={newGoalUnit}
                    onChange={(e) => setNewGoalUnit(e.target.value)}
                    placeholder="بطاقة، صفحة، ملزمة"
                    className="w-full px-3 py-2 bg-slate-50 dark:bg-slate-800 rounded-xl border border-slate-200 dark:border-slate-700 outline-none"
                  />
                </div>
              </div>

              <div className="flex gap-2 pt-3">
                <button
                  type="submit"
                  className="flex-1 py-2.5 bg-violet-600 hover:bg-violet-700 text-white font-bold rounded-xl"
                >
                  إضافة الهدف
                </button>
                <button
                  type="button"
                  onClick={() => setShowAddGoalModal(false)}
                  className="px-4 py-2.5 bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 font-bold rounded-xl"
                >
                  إلغاء
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Add Exam Modal */}
      {showAddExamModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/70 backdrop-blur-xs">
          <div className="bg-white dark:bg-slate-900 rounded-3xl max-w-md w-full p-6 shadow-2xl border border-slate-200 dark:border-slate-800 text-right">
            <h3 className="text-sm font-bold text-slate-900 dark:text-white mb-4">
              إضافة موعد اختبار أو مناوبة سريرية
            </h3>
            <form onSubmit={handleAddExamSubmit} className="space-y-3 text-xs">
              <div>
                <label className="block font-bold text-slate-500 mb-1">المادة أو المقرر:</label>
                <input
                  type="text"
                  required
                  value={newExamSubject}
                  onChange={(e) => setNewExamSubject(e.target.value)}
                  placeholder="مثال: امتحان الأطفال العملي (OSCE)"
                  className="w-full px-3 py-2 bg-slate-50 dark:bg-slate-800 rounded-xl border border-slate-200 dark:border-slate-700 outline-none"
                />
              </div>

              <div>
                <label className="block font-bold text-slate-500 mb-1">تاريخ الاختبار:</label>
                <input
                  type="date"
                  required
                  value={newExamDate}
                  onChange={(e) => setNewExamDate(e.target.value)}
                  className="w-full px-3 py-2 bg-slate-50 dark:bg-slate-800 rounded-xl border border-slate-200 dark:border-slate-700 outline-none"
                />
              </div>

              <div>
                <label className="block font-bold text-slate-500 mb-1">ملاحظات إضافية:</label>
                <input
                  type="text"
                  value={newExamNotes}
                  onChange={(e) => setNewExamNotes(e.target.value)}
                  placeholder="مثال: التركيز على حالات الجهاز التنفسي والإنعاش"
                  className="w-full px-3 py-2 bg-slate-50 dark:bg-slate-800 rounded-xl border border-slate-200 dark:border-slate-700 outline-none"
                />
              </div>

              <div className="flex gap-2 pt-3">
                <button
                  type="submit"
                  className="flex-1 py-2.5 bg-rose-600 hover:bg-rose-700 text-white font-bold rounded-xl"
                >
                  حفظ الموعد
                </button>
                <button
                  type="button"
                  onClick={() => setShowAddExamModal(false)}
                  className="px-4 py-2.5 bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 font-bold rounded-xl"
                >
                  إلغاء
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

    </div>
  );
};

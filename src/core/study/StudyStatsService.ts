/**
 * StudyStatsService
 * إدارة إحصائيات المذاكرة، مؤقتات التركيز، الأهداف اليومية، وتذكيرات الاستذكار
 */

export interface StudyGoal {
  id: string;
  title: string;
  targetCount: number;
  currentCount: number;
  unit: string;
  completed: boolean;
  category?: string;
}

export interface StudySessionLog {
  id: string;
  date: string; // YYYY-MM-DD
  durationMinutes: number;
  activityType: 'flashcards' | 'quiz' | 'lecture' | 'translate' | 'general';
  details?: string;
}

export interface StudyReminderConfig {
  dailyReminderEnabled: boolean;
  dailyReminderTime: string; // "20:00"
  spacedReviewReminder: boolean;
  eyeRestReminder: boolean;
  examAlertsEnabled: boolean;
  upcomingExams: {
    id: string;
    subject: string;
    date: string;
    notes?: string;
  }[];
}

class StudyStatsService {
  private totalMinutesStudied: number = 0;
  private streakDays: number = 1;
  private lastStudyDate: string = '';
  private sessions: StudySessionLog[] = [];
  private goals: StudyGoal[] = [];
  private reminderConfig: StudyReminderConfig = {
    dailyReminderEnabled: true,
    dailyReminderTime: '20:30',
    spacedReviewReminder: true,
    eyeRestReminder: true,
    examAlertsEnabled: true,
    upcomingExams: [
      {
        id: 'exam-1',
        subject: 'امتحان الباطنة والتشريح السريري',
        date: new Date(Date.now() + 7 * 24 * 60 * 60 * 1000).toISOString().split('T')[0],
        notes: 'مراجعة مصطلحات القلب والأوعية وجهاز الهضم'
      }
    ]
  };

  private listeners: (() => void)[] = [];

  constructor() {
    this.loadState();
  }

  private loadState() {
    if (typeof localStorage === 'undefined') return;

    try {
      const savedMinutes = localStorage.getItem('smt_study_minutes');
      if (savedMinutes) this.totalMinutesStudied = parseInt(savedMinutes, 10) || 0;

      const savedStreak = localStorage.getItem('smt_study_streak');
      if (savedStreak) this.streakDays = parseInt(savedStreak, 10) || 1;

      const savedLastDate = localStorage.getItem('smt_study_last_date');
      if (savedLastDate) this.lastStudyDate = savedLastDate;

      const savedSessions = localStorage.getItem('smt_study_sessions');
      if (savedSessions) this.sessions = JSON.parse(savedSessions);

      const savedGoals = localStorage.getItem('smt_study_goals');
      if (savedGoals) {
        this.goals = JSON.parse(savedGoals);
      } else {
        // Default initial medical goals
        this.goals = [
          {
            id: 'g-1',
            title: 'مراجعة بطاقات الفلاش السريرية',
            targetCount: 20,
            currentCount: 8,
            unit: 'بطاقة',
            completed: false,
            category: 'Flashcards'
          },
          {
            id: 'g-2',
            title: 'إتمام اختبار سريري تقييمي (MCQs)',
            targetCount: 1,
            currentCount: 1,
            unit: 'اختبار',
            completed: true,
            category: 'Quiz'
          },
          {
            id: 'g-3',
            title: 'تصفح وتلخيص ملزمة الأسبوع',
            targetCount: 1,
            currentCount: 0,
            unit: 'ملخص',
            completed: false,
            category: 'Summarizer'
          }
        ];
      }

      const savedReminders = localStorage.getItem('smt_study_reminders');
      if (savedReminders) {
        this.reminderConfig = JSON.parse(savedReminders);
      }

      this.checkDailyStreak();
    } catch (e) {
      console.warn('Error loading study stats', e);
    }
  }

  private checkDailyStreak() {
    const today = new Date().toISOString().split('T')[0];
    if (!this.lastStudyDate) {
      this.lastStudyDate = today;
      this.streakDays = 1;
      this.saveState();
      return;
    }

    if (this.lastStudyDate === today) {
      // Already logged today
      return;
    }

    const last = new Date(this.lastStudyDate);
    const curr = new Date(today);
    const diffDays = Math.round((curr.getTime() - last.getTime()) / (1000 * 60 * 60 * 24));

    if (diffDays === 1) {
      // Consecutive day!
      this.streakDays += 1;
      this.lastStudyDate = today;
    } else if (diffDays > 1) {
      // Streak broken, reset to 1
      this.streakDays = 1;
      this.lastStudyDate = today;
    }
    this.saveState();
  }

  private saveState() {
    if (typeof localStorage === 'undefined') return;
    try {
      localStorage.setItem('smt_study_minutes', String(this.totalMinutesStudied));
      localStorage.setItem('smt_study_streak', String(this.streakDays));
      localStorage.setItem('smt_study_last_date', this.lastStudyDate);
      localStorage.setItem('smt_study_sessions', JSON.stringify(this.sessions));
      localStorage.setItem('smt_study_goals', JSON.stringify(this.goals));
      localStorage.setItem('smt_study_reminders', JSON.stringify(this.reminderConfig));
    } catch (e) {
      console.warn('Error saving study stats', e);
    }
    this.notify();
  }

  public logStudySession(minutes: number, activityType: StudySessionLog['activityType'], details?: string) {
    if (minutes <= 0) return;
    this.totalMinutesStudied += minutes;

    const today = new Date().toISOString().split('T')[0];
    this.lastStudyDate = today;

    const newSession: StudySessionLog = {
      id: 'sess-' + Date.now(),
      date: today,
      durationMinutes: minutes,
      activityType,
      details
    };

    this.sessions.unshift(newSession);
    if (this.sessions.length > 50) this.sessions = this.sessions.slice(0, 50);

    this.saveState();
  }

  public getTotalMinutesStudied(): number {
    return this.totalMinutesStudied;
  }

  public getStreakDays(): number {
    return this.streakDays;
  }

  public getSessions(): StudySessionLog[] {
    return this.sessions;
  }

  public getGoals(): StudyGoal[] {
    return this.goals;
  }

  public addGoal(title: string, targetCount: number, unit: string, category?: string) {
    const newGoal: StudyGoal = {
      id: 'g-' + Date.now(),
      title,
      targetCount: Math.max(1, targetCount),
      currentCount: 0,
      unit: unit || 'مهمة',
      completed: false,
      category
    };
    this.goals.push(newGoal);
    this.saveState();
  }

  public toggleGoalCompleted(id: string) {
    const g = this.goals.find(x => x.id === id);
    if (!g) return;
    g.completed = !g.completed;
    if (g.completed) {
      g.currentCount = g.targetCount;
    }
    this.saveState();
  }

  public updateGoalProgress(id: string, delta: number) {
    const g = this.goals.find(x => x.id === id);
    if (!g) return;
    g.currentCount = Math.max(0, Math.min(g.targetCount, g.currentCount + delta));
    g.completed = g.currentCount >= g.targetCount;
    this.saveState();
  }

  public deleteGoal(id: string) {
    this.goals = this.goals.filter(x => x.id !== id);
    this.saveState();
  }

  public getReminderConfig(): StudyReminderConfig {
    return this.reminderConfig;
  }

  public updateReminderConfig(config: Partial<StudyReminderConfig>) {
    this.reminderConfig = { ...this.reminderConfig, ...config };
    this.saveState();
  }

  public addExam(subject: string, date: string, notes?: string) {
    this.reminderConfig.upcomingExams.push({
      id: 'exam-' + Date.now(),
      subject,
      date,
      notes
    });
    this.saveState();
  }

  public deleteExam(id: string) {
    this.reminderConfig.upcomingExams = this.reminderConfig.upcomingExams.filter(e => e.id !== id);
    this.saveState();
  }

  public subscribe(cb: () => void): () => void {
    this.listeners.push(cb);
    return () => {
      this.listeners = this.listeners.filter(l => l !== cb);
    };
  }

  private notify() {
    this.listeners.forEach(cb => cb());
  }
}

export const studyStatsService = new StudyStatsService();

import React, { createContext, useContext, useEffect, useState, useCallback } from 'react';
import {
  User,
  onAuthStateChanged,
  signInWithPopup,
  signOut
} from 'firebase/auth';
import {
  doc,
  getDoc,
  setDoc,
  updateDoc
} from 'firebase/firestore';
import {
  auth,
  db,
  googleProvider,
  handleFirestoreError,
  OperationType
} from '../../firebase';
import { isAndroidAppMode } from '../api/apiUrl';

export interface AuthContextValue {
  user: User | null;
  authReady: boolean;
  isSigningIn: boolean;
  authError: string | null;
  signInWithGoogle: () => Promise<boolean>;
  signOutUser: () => Promise<void>;
  getIdToken: (forceRefresh?: boolean) => Promise<string | null>;
  clearAuthError: () => void;
}

const AuthContext = createContext<AuthContextValue>({
  user: null,
  authReady: false,
  isSigningIn: false,
  authError: null,
  signInWithGoogle: async () => false,
  signOutUser: async () => {},
  getIdToken: async () => null,
  clearAuthError: () => {}
});

function truncateStr(val: string | null | undefined, maxLen: number): string | undefined {
  if (!val) return undefined;
  const trimmed = val.trim();
  if (!trimmed) return undefined;
  return trimmed.slice(0, maxLen);
}

async function ensureUserProfileDocument(firebaseUser: User): Promise<void> {
  const path = `users/${firebaseUser.uid}`;
  const ref = doc(db, 'users', firebaseUser.uid);

  let snap;
  try {
    snap = await getDoc(ref);
  } catch (error) {
    handleFirestoreError(error, OperationType.GET, path);
  }

  const nowIso = new Date().toISOString().slice(0, 40);
  const cleanName = truncateStr(firebaseUser.displayName, 120);
  const cleanEmail = truncateStr(firebaseUser.email, 180);
  const cleanPhoto = truncateStr(firebaseUser.photoURL, 500);

  if (!snap.exists()) {
    const newProfile: Record<string, any> = {
      uid: firebaseUser.uid,
      primaryProvider: 'gemini',
      manualProvider: 'gemini',
      autoFallbackEnabled: true,
      keyFallbackEnabled: true,
      geminiKeyPriority: 'key_1_first',
      openaiKeyPriority: 'key_1_first',
      dailyRequestLimit: 0,
      dailyRequestsUsed: 0,
      dailyUsageDate: nowIso.slice(0, 10),
      totalRequests: 0,
      geminiRequests: 0,
      openaiRequests: 0,
      estimatedTokens: 0,
      estimatedCostUsd: 0,
      updatedAt: nowIso
    };
    if (cleanName) newProfile.displayName = cleanName;
    if (cleanEmail) newProfile.email = cleanEmail;
    if (cleanPhoto) newProfile.photoURL = cleanPhoto;

    try {
      await setDoc(ref, newProfile);
    } catch (error) {
      handleFirestoreError(error, OperationType.CREATE, path);
    }
    return;
  }

  const existing = snap.data() || {};
  const updates: Record<string, any> = {};
  if (cleanName && existing.displayName !== cleanName) updates.displayName = cleanName;
  if (cleanEmail && existing.email !== cleanEmail) updates.email = cleanEmail;
  if (cleanPhoto && existing.photoURL !== cleanPhoto) updates.photoURL = cleanPhoto;

  if (Object.keys(updates).length > 0) {
    updates.updatedAt = nowIso;
    try {
      await updateDoc(ref, updates);
    } catch (error) {
      handleFirestoreError(error, OperationType.UPDATE, path);
    }
  }
}

export const AuthProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [user, setUser] = useState<User | null>(null);
  const [authReady, setAuthReady] = useState<boolean>(false);
  const [isSigningIn, setIsSigningIn] = useState<boolean>(false);
  const [authError, setAuthError] = useState<string | null>(null);

  useEffect(() => {
    const unsubscribe = onAuthStateChanged(auth, async (nextUser) => {
      setUser(nextUser);
      setAuthReady(true);
      if (nextUser) {
        try {
          await ensureUserProfileDocument(nextUser);
        } catch (err) {
          console.warn('User profile sync notice:', err);
        }
      }
    });
    return () => unsubscribe();
  }, []);

  const signInWithGoogle = useCallback(async (): Promise<boolean> => {
    setIsSigningIn(true);
    setAuthError(null);
    if (isAndroidAppMode()) {
      setIsSigningIn(false);
      setAuthError(
        'تسجيل الدخول بحساب Google غير مطلوب على تطبيق الأندرويد (تمنع Google النوافذ المنبثقة داخل WebView). يمكنك إضافة مفاتيح Gemini و OpenAI وتشغيل الإنترنت والذكاء الاصطناعي مباشرة بدون تسجيل دخول.'
      );
      return false;
    }
    try {
      const cred = await signInWithPopup(auth, googleProvider);
      if (cred.user) {
        await ensureUserProfileDocument(cred.user);
      }
      return true;
    } catch (err: any) {
      const code = String(err?.code || '');
      if (code === 'auth/popup-closed-by-user' || code === 'auth/cancelled-popup-request') {
        setAuthError('تم إلغاء نافذة تسجيل الدخول بحساب Google قبل إكمالها.');
      } else if (code === 'auth/popup-blocked') {
        setAuthError('تم حظر نافذة تسجيل الدخول المنبثقة. يمكنك متابعة حفظ مفاتيحك مباشرة على الجهاز دون الحاجة لتسجيل الدخول.');
      } else if (code === 'auth/unauthorized-domain' || code === 'auth/operation-not-supported-in-this-environment') {
        setAuthError('هذا النطاق غير مفعّل لـ Google OAuth حالياً. يمكنك حفظ واستخدام مفاتيح API مباشرة بدون تسجيل دخول.');
      } else if (code === 'auth/network-request-failed') {
        setAuthError('تعذر الاتصال بخدمة Google للمصادقة. تحقق من الاتصال بالإنترنت.');
      } else {
        setAuthError('تعذر إكمال تسجيل الدخول بحساب Google حالياً. جميع الميزات ومفاتيح API تعمل مباشرة بدونه.');
      }
      return false;
    } finally {
      setIsSigningIn(false);
    }
  }, []);

  const signOutUser = useCallback(async (): Promise<void> => {
    setAuthError(null);
    try {
      await signOut(auth);
    } catch (err: any) {
      setAuthError(err?.message || 'حدث خطأ أثناء تسجيل الخروج.');
    }
  }, []);

  const getIdToken = useCallback(async (forceRefresh = false): Promise<string | null> => {
    const current = auth.currentUser;
    if (!current) return null;
    try {
      return await current.getIdToken(forceRefresh);
    } catch {
      return null;
    }
  }, []);

  const clearAuthError = useCallback(() => setAuthError(null), []);

  return (
    <AuthContext.Provider
      value={{
        user,
        authReady,
        isSigningIn,
        authError,
        signInWithGoogle,
        signOutUser,
        getIdToken,
        clearAuthError
      }}
    >
      {children}
    </AuthContext.Provider>
  );
};

export function useAuth(): AuthContextValue {
  return useContext(AuthContext);
}

import React, { useState, useRef, useEffect, useCallback } from 'react';
import { Camera, X, RotateCcw, Image, AlertCircle, Sparkles, ShieldCheck, Check } from 'lucide-react';
import { permissionsManager } from '../core/device/PermissionsManager';

interface LiveCameraModalProps {
  isOpen: boolean;
  onClose: () => void;
  onCapture: (imageDataUrl: string) => void;
  title?: string;
}

export const LiveCameraModal: React.FC<LiveCameraModalProps> = ({
  isOpen,
  onClose,
  onCapture,
  title = 'التقاط مباشر عبر كاميرا الهاتف'
}) => {
  const [facingMode, setFacingMode] = useState<'environment' | 'user'>('environment');
  const [cameraError, setCameraError] = useState<string>('');
  const [isLoading, setIsLoading] = useState<boolean>(true);
  const [isFlashing, setIsFlashing] = useState<boolean>(false);
  const [permissionGranted, setPermissionGranted] = useState<boolean>(false);
  
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const galleryInputRef = useRef<HTMLInputElement>(null);
  const nativeCameraInputRef = useRef<HTMLInputElement>(null);

  const stopCamera = useCallback(() => {
    if (streamRef.current) {
      streamRef.current.getTracks().forEach(track => {
        try {
          track.stop();
        } catch {}
      });
      streamRef.current = null;
    }
  }, []);

  const attachStreamToVideo = useCallback((stream: MediaStream) => {
    if (videoRef.current) {
      videoRef.current.srcObject = stream;
      videoRef.current.setAttribute('playsinline', 'true');
      videoRef.current.setAttribute('webkit-playsinline', 'true');
      videoRef.current.play().then(() => {
        setIsLoading(false);
      }).catch(err => {
        console.warn('Video play caught:', err);
        setIsLoading(false);
      });
    }
  }, []);

  const startCamera = useCallback(async () => {
    setIsLoading(true);
    setCameraError('');
    stopCamera();

    // Auto timeout so loading spinner never blocks the user indefinitely
    const safetyTimeout = setTimeout(() => {
      setIsLoading(false);
    }, 2800);

    try {
      if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
        clearTimeout(safetyTimeout);
        throw new Error('المتصفح لا يدعم الوصول المباشر لكاميرا الويب. يمكنك استخدام كاميرا الهاتف الأصلية أو اختيار صورة أدناه.');
      }

      let stream: MediaStream | null = null;
      try {
        stream = await navigator.mediaDevices.getUserMedia({
          video: {
            facingMode: { ideal: facingMode },
            width: { ideal: 1920 },
            height: { ideal: 1080 }
          },
          audio: false
        });
      } catch (e) {
        console.warn('High-res camera failed, trying standard mobile constraints:', e);
        try {
          stream = await navigator.mediaDevices.getUserMedia({
            video: { facingMode: { ideal: facingMode } },
            audio: false
          });
        } catch {
          // Final fallback
          stream = await navigator.mediaDevices.getUserMedia({
            video: true,
            audio: false
          });
        }
      }

      clearTimeout(safetyTimeout);
      streamRef.current = stream;
      setPermissionGranted(true);
      attachStreamToVideo(stream);
      setIsLoading(false);
    } catch (err: any) {
      clearTimeout(safetyTimeout);
      setIsLoading(false);
      console.warn('Camera start error:', err);
      if (err.name === 'NotAllowedError' || err.name === 'PermissionDeniedError') {
        setCameraError('تم رفض إذن الكاميرا. يمكنك الضغط على زر "تفعيل الإذن" أدناه أو استخدام كاميرا الهاتف الأصلية مباشرة.');
      } else if (err.name === 'NotFoundError' || err.name === 'DevicesNotFoundError') {
        setCameraError('لم يتم العثور على كاميرا في هذا الجهاز.');
      } else {
        setCameraError(err.message || 'تعذر تشغيل الكاميرا المباشرة داخل التطبيق.');
      }
    }
  }, [facingMode, stopCamera, attachStreamToVideo]);

  // Handle ref assignment ensuring stream is attached even if video element mounts slightly later
  const setVideoRef = useCallback((node: HTMLVideoElement | null) => {
    videoRef.current = node;
    if (node && streamRef.current) {
      attachStreamToVideo(streamRef.current);
    }
  }, [attachStreamToVideo]);

  useEffect(() => {
    if (isOpen) {
      startCamera();
    } else {
      stopCamera();
    }

    return () => {
      stopCamera();
    };
  }, [isOpen, startCamera, stopCamera]);

  const handleCapture = () => {
    if (!videoRef.current) return;

    setIsFlashing(true);
    setTimeout(() => setIsFlashing(false), 250);

    const video = videoRef.current;
    const canvas = document.createElement('canvas');
    canvas.width = video.videoWidth || 1280;
    canvas.height = video.videoHeight || 720;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    ctx.drawImage(video, 0, 0, canvas.width, canvas.height);
    const dataUrl = canvas.toDataURL('image/jpeg', 0.95);

    stopCamera();
    onCapture(dataUrl);
    onClose();
  };

  const handleFileSelect = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string') {
        stopCamera();
        onCapture(reader.result);
        onClose();
      }
    };
    reader.readAsDataURL(file);
  };

  const handleRequestRealPermission = async () => {
    const res = await permissionsManager.requestCameraPermission();
    if (res.success) {
      startCamera();
    } else {
      setCameraError(res.message);
    }
  };

  const toggleFacingMode = () => {
    setFacingMode(prev => (prev === 'environment' ? 'user' : 'environment'));
  };

  if (!isOpen) return null;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/90 p-3 sm:p-4 animate-fadeIn">
      {/* Hidden file inputs: One for Gallery, and One Native Camera with capture="environment" */}
      <input
        type="file"
        ref={galleryInputRef}
        onChange={handleFileSelect}
        accept="image/*"
        className="hidden"
      />
      <input
        type="file"
        ref={nativeCameraInputRef}
        onChange={handleFileSelect}
        accept="image/*"
        capture="environment"
        className="hidden"
      />

      <div className="relative w-full max-w-xl bg-slate-900 border border-slate-700 rounded-3xl overflow-hidden shadow-2xl flex flex-col max-h-[92vh]">
        {/* Header */}
        <div className="flex items-center justify-between p-4 bg-slate-900/90 backdrop-blur-md border-b border-slate-800 text-white z-10">
          <div className="flex items-center gap-2">
            <Camera className="w-5 h-5 text-cyan-400" />
            <span className="font-bold text-sm sm:text-base">{title}</span>
            {permissionGranted && (
              <span className="text-[10px] bg-emerald-500/20 text-emerald-300 border border-emerald-500/40 px-2 py-0.5 rounded-full font-bold flex items-center gap-1">
                <Check className="w-3 h-3" />
                <span>إذن مفعل</span>
              </span>
            )}
          </div>
          <button
            onClick={onClose}
            className="p-1.5 rounded-full hover:bg-slate-800 text-slate-400 hover:text-white transition-colors"
            title="إغلاق"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Viewfinder Area */}
        <div className="relative flex-1 bg-black min-h-[360px] sm:min-h-[440px] flex items-center justify-center overflow-hidden">
          {/* Shutter flash animation */}
          {isFlashing && (
            <div className="absolute inset-0 bg-white z-30 animate-fadeOut pointer-events-none" />
          )}

          {cameraError ? (
            <div className="p-6 text-center text-white max-w-md">
              <AlertCircle className="w-12 h-12 text-rose-500 mx-auto mb-3" />
              <h3 className="font-bold text-base mb-1">تعذر تشغيل الكاميرا المباشرة</h3>
              <p className="text-xs text-slate-300 mb-5 leading-relaxed">{cameraError}</p>
              
              <div className="flex flex-col gap-2.5 justify-center">
                <button
                  onClick={() => nativeCameraInputRef.current?.click()}
                  className="px-4 py-3 bg-gradient-to-r from-cyan-600 to-blue-600 hover:from-cyan-700 hover:to-blue-700 text-white text-xs font-bold rounded-xl flex items-center justify-center gap-2 transition-all shadow-md shadow-cyan-600/25"
                >
                  <Camera className="w-4 h-4" />
                  <span>فتح كاميرا الهاتف الأصلية (Native Camera)</span>
                </button>

                <div className="flex gap-2">
                  <button
                    onClick={handleRequestRealPermission}
                    className="flex-1 px-4 py-2.5 bg-emerald-700 hover:bg-emerald-600 text-white text-xs font-bold rounded-xl flex items-center justify-center gap-1.5 transition-all"
                  >
                    <ShieldCheck className="w-4 h-4" />
                    <span>تفعيل الإذن الحقيقي</span>
                  </button>

                  <button
                    onClick={() => galleryInputRef.current?.click()}
                    className="flex-1 px-4 py-2.5 bg-slate-800 hover:bg-slate-700 text-slate-200 text-xs font-bold rounded-xl flex items-center justify-center gap-1.5 transition-all"
                  >
                    <Image className="w-4 h-4" />
                    <span>المعرض</span>
                  </button>
                </div>
              </div>
            </div>
          ) : (
            <>
              <video
                ref={setVideoRef}
                autoPlay
                playsInline
                muted
                className="w-full h-full object-cover"
              />

              {/* Viewfinder Target Overlays */}
              <div className="absolute inset-6 pointer-events-none flex flex-col justify-between">
                <div className="flex justify-between">
                  <div className="w-8 h-8 border-t-4 border-r-4 border-cyan-400 rounded-tr-lg" />
                  <div className="w-8 h-8 border-t-4 border-l-4 border-cyan-400 rounded-tl-lg" />
                </div>

                <div className="text-center">
                  <div className="inline-block px-3 py-1 rounded-full bg-black/60 backdrop-blur-md text-white text-xs font-medium border border-white/20">
                    وجّه الكاميرا نحو الصفحة أو التقرير الطبي
                  </div>
                </div>

                <div className="flex justify-between">
                  <div className="w-8 h-8 border-b-4 border-r-4 border-cyan-400 rounded-br-lg" />
                  <div className="w-8 h-8 border-b-4 border-l-4 border-cyan-400 rounded-bl-lg" />
                </div>
              </div>

              {isLoading && (
                <div className="absolute inset-0 bg-slate-950/80 flex flex-col items-center justify-center text-white gap-3 z-20">
                  <div className="w-8 h-8 border-3 border-cyan-500 border-t-transparent rounded-full animate-spin" />
                  <span className="text-xs font-bold">جاري تشغيل الكاميرا المباشرة...</span>
                  <button
                    onClick={() => nativeCameraInputRef.current?.click()}
                    className="mt-3 text-[11px] text-cyan-400 hover:underline"
                  >
                    استخدام كاميرا الهاتف الأصلية بدلاً من البث المباشر
                  </button>
                </div>
              )}
            </>
          )}
        </div>

        {/* Action Controls Bar */}
        <div className="p-4 bg-slate-900 border-t border-slate-800 flex items-center justify-around gap-4 z-10">
          <button
            onClick={() => galleryInputRef.current?.click()}
            className="p-3 bg-slate-800 hover:bg-slate-700 text-slate-300 rounded-2xl flex flex-col items-center gap-1 transition-all text-[11px] font-bold"
            title="اختيار من المعرض"
          >
            <Image className="w-5 h-5 text-sky-400" />
            <span>المعرض</span>
          </button>

          {/* Shutter Capture Button */}
          <button
            onClick={handleCapture}
            disabled={Boolean(cameraError)}
            className="w-18 h-18 rounded-full bg-gradient-to-tr from-cyan-500 to-blue-600 hover:from-cyan-400 hover:to-blue-500 text-white shadow-xl shadow-cyan-500/30 flex items-center justify-center p-1.5 transition-all transform active:scale-95 disabled:opacity-50 disabled:pointer-events-none"
            title="التقاط الصورة"
          >
            <div className="w-full h-full rounded-full border-3 border-white flex items-center justify-center bg-cyan-600/50">
              <Camera className="w-7 h-7" />
            </div>
          </button>

          <button
            onClick={toggleFacingMode}
            disabled={Boolean(cameraError)}
            className="p-3 bg-slate-800 hover:bg-slate-700 text-slate-300 rounded-2xl flex flex-col items-center gap-1 transition-all text-[11px] font-bold disabled:opacity-40"
            title="تبديل الكاميرا (أمامية / خلفية)"
          >
            <RotateCcw className="w-5 h-5 text-amber-400" />
            <span>تبديل</span>
          </button>
        </div>
      </div>
    </div>
  );
};

import React, { useState, useRef, useEffect } from 'react';
import { Crop, RotateCw, RotateCcw, Check, Scan, X } from 'lucide-react';
import { memoryManager } from '../core/device/MemoryManager';

interface ImageCropModalProps {
  isOpen: boolean;
  imageSrc: string;
  onClose: () => void;
  onConfirm: (finalImageDataUrl: string, wasCropped: boolean) => void;
  title?: string;
}

interface CropRect {
  x: number;      // 0..100
  y: number;      // 0..100
  width: number;  // 5..100
  height: number; // 5..100
}

type DragMode = 'move' | 'nw' | 'ne' | 'sw' | 'se' | null;

export const ImageCropModal: React.FC<ImageCropModalProps> = ({
  isOpen,
  imageSrc,
  onClose,
  onConfirm,
  title = 'تحديد منطقة النص أو المسح الكامل'
}) => {
  const [workingSrc, setWorkingSrc] = useState<string>(imageSrc);
  const [cropRect, setCropRect] = useState<CropRect>({ x: 8, y: 12, width: 84, height: 76 });
  const [dragMode, setDragMode] = useState<DragMode>(null);
  const [isApplying, setIsApplying] = useState<boolean>(false);

  const dragStartRef = useRef<{
    clientX: number;
    clientY: number;
    rect: CropRect;
  } | null>(null);
  const imageBoxRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (isOpen && imageSrc) {
      setWorkingSrc(imageSrc);
      setCropRect({ x: 8, y: 12, width: 84, height: 76 });
      setDragMode(null);
      setIsApplying(false);
    }
  }, [isOpen, imageSrc]);

  if (!isOpen || !imageSrc) return null;

  const startDrag = (mode: DragMode, e: React.PointerEvent) => {
    e.stopPropagation();
    e.preventDefault();
    try {
      (e.currentTarget as HTMLElement).setPointerCapture(e.pointerId);
    } catch {}
    setDragMode(mode);
    dragStartRef.current = {
      clientX: e.clientX,
      clientY: e.clientY,
      rect: { ...cropRect }
    };
  };

  const handlePointerMove = (e: React.PointerEvent) => {
    if (!dragMode || !dragStartRef.current || !imageBoxRef.current) return;
    const bounds = imageBoxRef.current.getBoundingClientRect();
    if (!bounds.width || !bounds.height) return;

    const dxPct = ((e.clientX - dragStartRef.current.clientX) / bounds.width) * 100;
    const dyPct = ((e.clientY - dragStartRef.current.clientY) / bounds.height) * 100;
    const start = dragStartRef.current.rect;
    const minSize = 10;

    let { x, y, width, height } = start;

    if (dragMode === 'move') {
      x = Math.max(0, Math.min(100 - width, start.x + dxPct));
      y = Math.max(0, Math.min(100 - height, start.y + dyPct));
    } else if (dragMode === 'nw') {
      const nextX = Math.max(0, Math.min(start.x + start.width - minSize, start.x + dxPct));
      const nextY = Math.max(0, Math.min(start.y + start.height - minSize, start.y + dyPct));
      width = start.width + (start.x - nextX);
      height = start.height + (start.y - nextY);
      x = nextX;
      y = nextY;
    } else if (dragMode === 'ne') {
      const nextY = Math.max(0, Math.min(start.y + start.height - minSize, start.y + dyPct));
      width = Math.max(minSize, Math.min(100 - start.x, start.width + dxPct));
      height = start.height + (start.y - nextY);
      y = nextY;
    } else if (dragMode === 'sw') {
      const nextX = Math.max(0, Math.min(start.x + start.width - minSize, start.x + dxPct));
      width = start.width + (start.x - nextX);
      height = Math.max(minSize, Math.min(100 - start.y, start.height + dyPct));
      x = nextX;
    } else if (dragMode === 'se') {
      width = Math.max(minSize, Math.min(100 - start.x, start.width + dxPct));
      height = Math.max(minSize, Math.min(100 - start.y, start.height + dyPct));
    }

    setCropRect({ x, y, width, height });
  };

  const endDrag = (e?: React.PointerEvent) => {
    if (e) {
      try {
        if ((e.currentTarget as HTMLElement).hasPointerCapture(e.pointerId)) {
          (e.currentTarget as HTMLElement).releasePointerCapture(e.pointerId);
        }
      } catch {}
    }
    setDragMode(null);
    dragStartRef.current = null;
  };

  const handleRotate90 = () => {
    const img = new Image();
    img.crossOrigin = 'anonymous';
    img.onload = () => {
      const canvas = document.createElement('canvas');
      canvas.width = img.naturalHeight || img.height;
      canvas.height = img.naturalWidth || img.width;
      const ctx = canvas.getContext('2d');
      if (!ctx) return;
      ctx.translate(canvas.width / 2, canvas.height / 2);
      ctx.rotate(Math.PI / 2);
      ctx.drawImage(img, -img.naturalWidth / 2, -img.naturalHeight / 2);
      const rotated = canvas.toDataURL('image/png', 0.95);
      memoryManager.releaseCanvas(canvas);
      setWorkingSrc(rotated);
      setCropRect({ x: 6, y: 8, width: 88, height: 84 });
    };
    img.src = workingSrc;
  };

  const handleConfirmCropped = () => {
    setIsApplying(true);
    const img = new Image();
    img.crossOrigin = 'anonymous';
    img.onload = () => {
      const natW = img.naturalWidth || img.width || 1200;
      const natH = img.naturalHeight || img.height || 800;

      const sx = Math.max(0, Math.round((cropRect.x / 100) * natW));
      const sy = Math.max(0, Math.round((cropRect.y / 100) * natH));
      const sw = Math.max(20, Math.min(natW - sx, Math.round((cropRect.width / 100) * natW)));
      const sh = Math.max(20, Math.min(natH - sy, Math.round((cropRect.height / 100) * natH)));

      const canvas = document.createElement('canvas');
      canvas.width = sw;
      canvas.height = sh;
      const ctx = canvas.getContext('2d');
      if (!ctx) {
        setIsApplying(false);
        onConfirm(workingSrc, false);
        return;
      }

      ctx.drawImage(img, sx, sy, sw, sh, 0, 0, sw, sh);
      const croppedUrl = canvas.toDataURL('image/png', 0.96);
      memoryManager.releaseCanvas(canvas);
      setIsApplying(false);
      onConfirm(croppedUrl, true);
    };
    img.onerror = () => {
      setIsApplying(false);
      onConfirm(workingSrc, false);
    };
    img.src = workingSrc;
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/90 backdrop-blur-md p-3 sm:p-5 animate-fadeIn"
      onPointerMove={handlePointerMove}
      onPointerUp={endDrag}
      onPointerCancel={endDrag}
    >
      <div className="bg-slate-900 border border-slate-700 rounded-3xl max-w-3xl w-full overflow-hidden shadow-2xl flex flex-col max-h-[94vh] text-white">
        {/* Header */}
        <div className="p-4 bg-slate-950/90 border-b border-slate-800 flex items-center justify-between gap-3">
          <div className="flex items-center gap-2">
            <Crop className="w-5 h-5 text-red-500" />
            <div>
              <h3 className="font-bold text-sm sm:text-base">{title}</h3>
              <p className="text-[11px] text-slate-400">
                اسحب الزوايا لاقتصاص منطقة النص المطلوبة أو اضغط «مسح الصورة كاملة» مباشرة
              </p>
            </div>
          </div>

          <div className="flex items-center gap-1.5">
            <button
              onClick={handleRotate90}
              className="p-2 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-200 text-xs font-bold flex items-center gap-1"
              title="تدوير 90 درجة"
            >
              <RotateCw className="w-4 h-4" />
              <span className="hidden sm:inline">تدوير</span>
            </button>
            <button
              onClick={() => setCropRect({ x: 5, y: 5, width: 90, height: 90 })}
              className="p-2 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-200 text-xs font-bold flex items-center gap-1"
              title="إعادة التحديد"
            >
              <RotateCcw className="w-4 h-4" />
            </button>
            <button
              onClick={onClose}
              className="p-2 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-400 hover:text-white"
              title="إلغاء"
            >
              <X className="w-5 h-5" />
            </button>
          </div>
        </div>

        {/* Interactive Image + Crop Frame */}
        <div className="flex-1 bg-black p-3 flex items-center justify-center overflow-hidden min-h-[320px] max-h-[64vh]">
          <div
            ref={imageBoxRef}
            className="relative inline-block max-w-full max-h-[60vh] select-none touch-none"
          >
            <img
              src={workingSrc}
              alt="Crop preview"
              className="max-w-full max-h-[60vh] w-auto h-auto object-contain rounded-lg pointer-events-none block"
            />

            {/* Darkened outside mask rendered via 4 edge strips */}
            <div
              className="absolute inset-x-0 top-0 bg-black/55 pointer-events-none"
              style={{ height: `${cropRect.y}%` }}
            />
            <div
              className="absolute inset-x-0 bottom-0 bg-black/55 pointer-events-none"
              style={{ top: `${cropRect.y + cropRect.height}%` }}
            />
            <div
              className="absolute left-0 bg-black/55 pointer-events-none"
              style={{
                top: `${cropRect.y}%`,
                height: `${cropRect.height}%`,
                width: `${cropRect.x}%`
              }}
            />
            <div
              className="absolute right-0 bg-black/55 pointer-events-none"
              style={{
                top: `${cropRect.y}%`,
                height: `${cropRect.height}%`,
                left: `${cropRect.x + cropRect.width}%`
              }}
            />

            {/* Active Selection Box */}
            <div
              onPointerDown={(e) => startDrag('move', e)}
              style={{
                left: `${cropRect.x}%`,
                top: `${cropRect.y}%`,
                width: `${cropRect.width}%`,
                height: `${cropRect.height}%`
              }}
              className="absolute border-2 border-red-500 shadow-[0_0_0_1px_rgba(255,255,255,0.6)] cursor-move"
            >
              {/* Rule of thirds grid lines */}
              <div className="absolute inset-x-0 top-1/3 border-t border-white/25 pointer-events-none" />
              <div className="absolute inset-x-0 top-2/3 border-t border-white/25 pointer-events-none" />
              <div className="absolute inset-y-0 left-1/3 border-l border-white/25 pointer-events-none" />
              <div className="absolute inset-y-0 left-2/3 border-l border-white/25 pointer-events-none" />

              {/* 4 Corner Resize Handles */}
              <div
                onPointerDown={(e) => startDrag('nw', e)}
                className="absolute -top-2.5 -left-2.5 w-6 h-6 rounded-full bg-red-600 border-2 border-white shadow-md cursor-nwse-resize"
              />
              <div
                onPointerDown={(e) => startDrag('ne', e)}
                className="absolute -top-2.5 -right-2.5 w-6 h-6 rounded-full bg-red-600 border-2 border-white shadow-md cursor-nesw-resize"
              />
              <div
                onPointerDown={(e) => startDrag('sw', e)}
                className="absolute -bottom-2.5 -left-2.5 w-6 h-6 rounded-full bg-red-600 border-2 border-white shadow-md cursor-nesw-resize"
              />
              <div
                onPointerDown={(e) => startDrag('se', e)}
                className="absolute -bottom-2.5 -right-2.5 w-6 h-6 rounded-full bg-red-600 border-2 border-white shadow-md cursor-nwse-resize"
              />
            </div>
          </div>
        </div>

        {/* Footer Actions */}
        <div className="p-4 bg-slate-950 border-t border-slate-800 flex flex-col sm:flex-row items-stretch sm:items-center justify-between gap-2.5">
          <button
            onClick={() => onConfirm(workingSrc, false)}
            disabled={isApplying}
            className="px-4 py-3 bg-slate-800 hover:bg-slate-700 text-white rounded-xl font-bold text-xs sm:text-sm flex items-center justify-center gap-2 border border-slate-600 transition-colors"
          >
            <Scan className="w-4 h-4 text-cyan-400" />
            <span>مسح الصورة كاملة كما هي</span>
          </button>

          <button
            onClick={handleConfirmCropped}
            disabled={isApplying}
            className="px-5 py-3 bg-gradient-to-r from-red-600 to-rose-600 hover:from-red-700 hover:to-rose-700 text-white rounded-xl font-extrabold text-xs sm:text-sm flex items-center justify-center gap-2 shadow-lg shadow-red-600/30 transition-all"
          >
            <Check className="w-4 h-4" />
            <span>{isApplying ? 'جاري القص...' : 'مسح المنطقة المحددة (قص وترجمة)'}</span>
          </button>
        </div>
      </div>
    </div>
  );
};

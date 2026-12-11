import React, { useState } from 'react';
import {
  FolderPlus,
  X,
  Plus,
  Folder,
  Trash2,
  Check,
  Stethoscope,
  BookOpen,
  Filter,
  Sparkles,
  ArrowRight
} from 'lucide-react';
import { MedicalDomain } from '../types';
import { dictionaryService } from '../core/dictionary/DictionaryService';
import { MEDICAL_DOMAINS } from '../core/dictionary/medicalDictionaryData';

interface DictionaryCategoriesModalProps {
  isOpen: boolean;
  onClose: () => void;
  selectedDomain: MedicalDomain | 'ALL';
  onSelectDomain: (domain: MedicalDomain | 'ALL') => void;
  termCounts: Record<string, number>;
}

export const DictionaryCategoriesModal: React.FC<DictionaryCategoriesModalProps> = ({
  isOpen,
  onClose,
  selectedDomain,
  onSelectDomain,
  termCounts
}) => {
  const [newCategoryName, setNewCategoryName] = useState<string>('');
  const [searchTerm, setSearchTerm] = useState<string>('');
  const [allDomains, setAllDomains] = useState<string[]>(() => dictionaryService.getAllDomains());
  const [customDomains, setCustomDomains] = useState<string[]>(() => dictionaryService.getCustomDomains());
  const [errorMessage, setErrorMessage] = useState<string>('');
  const [confirmDeleteDomain, setConfirmDeleteDomain] = useState<string | null>(null);

  if (!isOpen) return null;

  const handleAddCategory = (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = newCategoryName.trim();
    if (!trimmed) return;

    if (allDomains.includes(trimmed)) {
      setErrorMessage('هذا التصنيف الطبي موجود بالفعل في القائمة.');
      setTimeout(() => setErrorMessage(''), 3000);
      return;
    }

    dictionaryService.addCustomDomain(trimmed);
    setAllDomains(dictionaryService.getAllDomains());
    setCustomDomains(dictionaryService.getCustomDomains());
    setNewCategoryName('');
    setErrorMessage('');
    onSelectDomain(trimmed);
  };

  const handleExecuteDelete = (domain: string) => {
    dictionaryService.removeCustomDomain(domain);
    setAllDomains(dictionaryService.getAllDomains());
    setCustomDomains(dictionaryService.getCustomDomains());
    if (selectedDomain === domain) {
      onSelectDomain('ALL');
    }
    setConfirmDeleteDomain(null);
  };

  const handleDeleteCustom = (domain: string, e: React.MouseEvent) => {
    e.stopPropagation();
    setConfirmDeleteDomain(domain);
  };

  const filtered = allDomains.filter(d =>
    d.toLowerCase().includes(searchTerm.toLowerCase().trim())
  );

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-4 bg-slate-950/70 backdrop-blur-xs animate-fadeIn">
      <div className="bg-white dark:bg-slate-900 rounded-3xl max-w-2xl w-full max-h-[90vh] flex flex-col shadow-2xl border border-slate-200 dark:border-slate-800 text-right overflow-hidden">
        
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
                <FolderPlus className="w-5 h-5 text-violet-600" />
                <span>إدارة وتصفح تصنيفات القاموس الطبي</span>
              </h3>
              <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5">
                تصفح التخصصات الطبية وإضافة تصنيفات سريرية ومقررات مخصصة
              </p>
            </div>
          </div>
        </div>

        {/* Add New Category Form */}
        <div className="p-4 sm:p-5 bg-slate-50/70 dark:bg-slate-800/40 border-b border-slate-100 dark:border-slate-800">
          <form onSubmit={handleAddCategory} className="flex gap-2">
            <input
              type="text"
              value={newCategoryName}
              onChange={(e) => setNewCategoryName(e.target.value)}
              placeholder="اكتب اسم تصنيف جديد (مثال: مناوبة الباطنة، مراجعة الفاينل، كيمياء سريرية)..."
              className="flex-1 px-4 py-2.5 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-xs sm:text-sm font-semibold text-slate-900 dark:text-white outline-none focus:border-violet-500"
            />
            <button
              type="submit"
              disabled={!newCategoryName.trim()}
              className="px-4 py-2.5 bg-violet-600 hover:bg-violet-700 disabled:opacity-50 text-white rounded-2xl font-bold text-xs sm:text-sm flex items-center gap-1.5 transition-all shadow-md shadow-violet-600/20 shrink-0"
            >
              <Plus className="w-4 h-4" />
              <span>إضافة تصنيف</span>
            </button>
          </form>

          {errorMessage && (
            <div className="mt-2 text-xs font-bold text-rose-600 dark:text-rose-400 bg-rose-50 dark:bg-rose-950/60 p-2.5 rounded-xl border border-rose-200 dark:border-rose-900 animate-fadeIn">
              ⚠️ {errorMessage}
            </div>
          )}

          {confirmDeleteDomain && (
            <div className="mt-2 p-3 rounded-2xl bg-amber-50 dark:bg-amber-950/50 border border-amber-300 dark:border-amber-800 text-xs flex items-center justify-between animate-fadeIn">
              <span className="font-bold text-amber-900 dark:text-amber-200">
                هل أنت متأكد من حذف التصنيف "{confirmDeleteDomain}"؟
              </span>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => handleExecuteDelete(confirmDeleteDomain)}
                  className="px-3 py-1 bg-rose-600 hover:bg-rose-700 text-white rounded-lg font-bold text-xs"
                >
                  نعم، احذف
                </button>
                <button
                  type="button"
                  onClick={() => setConfirmDeleteDomain(null)}
                  className="px-2.5 py-1 bg-slate-200 dark:bg-slate-700 text-slate-700 dark:text-slate-200 rounded-lg text-xs font-bold"
                >
                  إلغاء
                </button>
              </div>
            </div>
          )}
        </div>

        {/* Search Categories Input */}
        <div className="px-5 pt-4 pb-2">
          <input
            type="text"
            value={searchTerm}
            onChange={(e) => setSearchTerm(e.target.value)}
            placeholder="ابحث بين التصنيفات المتاحة..."
            className="w-full px-3.5 py-2 bg-slate-100 dark:bg-slate-800 rounded-xl text-xs font-medium text-slate-900 dark:text-slate-100 border border-transparent focus:border-violet-400 outline-none"
          />
        </div>

        {/* Categories Grid */}
        <div className="p-5 overflow-y-auto flex-1 max-h-[420px] scrollbar-thin">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
            {/* All Domains Option */}
            <div
              onClick={() => {
                onSelectDomain('ALL');
                onClose();
              }}
              className={`p-3.5 rounded-2xl border text-right cursor-pointer transition-all flex items-center justify-between ${
                selectedDomain === 'ALL'
                  ? 'bg-violet-50 dark:bg-violet-950/70 border-violet-500 text-violet-900 dark:text-violet-200 font-black shadow-xs'
                  : 'bg-white dark:bg-slate-900 border-slate-200 dark:border-slate-800 hover:border-violet-300'
              }`}
            >
              <div className="flex items-center gap-2.5">
                <div className="p-2 rounded-xl bg-violet-100 dark:bg-violet-900/60 text-violet-600">
                  <BookOpen className="w-4 h-4" />
                </div>
                <div>
                  <span className="text-xs font-bold block">جميع التخصصات الطبية</span>
                  <span className="text-[10px] text-slate-400">تصفح المصطلحات الكاملة</span>
                </div>
              </div>
              {selectedDomain === 'ALL' && <Check className="w-4 h-4 text-violet-600" />}
            </div>

            {/* Individual Domain Cards */}
            {filtered.map(domain => {
              const count = termCounts[domain] || 0;
              const isSelected = selectedDomain === domain;
              const isCustom = customDomains.includes(domain);

              return (
                <div
                  key={domain}
                  onClick={() => {
                    onSelectDomain(domain);
                    onClose();
                  }}
                  className={`p-3.5 rounded-2xl border text-right cursor-pointer transition-all flex items-center justify-between ${
                    isSelected
                      ? 'bg-violet-50 dark:bg-violet-950/70 border-violet-500 text-violet-900 dark:text-violet-200 font-bold shadow-xs'
                      : 'bg-white dark:bg-slate-900 border-slate-200 dark:border-slate-800 hover:border-violet-300'
                  }`}
                >
                  <div className="flex items-center gap-2.5 overflow-hidden">
                    <div className="p-2 rounded-xl bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 shrink-0">
                      <Folder className="w-4 h-4" />
                    </div>
                    <div className="truncate">
                      <div className="flex items-center gap-1.5">
                        <span className="text-xs font-bold truncate">{domain}</span>
                        {isCustom && (
                          <span className="text-[9px] px-1.5 py-0.2 rounded-full bg-amber-100 dark:bg-amber-950 text-amber-700 dark:text-amber-300 font-semibold border border-amber-200 shrink-0">
                            مخصص
                          </span>
                        )}
                      </div>
                      <span className="text-[10px] text-slate-400">
                        {count} {count === 1 ? 'مصطلح' : 'مصطلحات'}
                      </span>
                    </div>
                  </div>

                  <div className="flex items-center gap-1 shrink-0">
                    {isCustom && (
                      <button
                        type="button"
                        onClick={(e) => handleDeleteCustom(domain, e)}
                        className="p-1.5 text-slate-400 hover:text-red-500 rounded-lg transition-colors"
                        title="حذف هذا التصنيف المخصص"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    )}
                    {isSelected && <Check className="w-4 h-4 text-violet-600" />}
                  </div>
                </div>
              );
            })}
          </div>
        </div>

        {/* Footer */}
        <div className="p-4 border-t border-slate-100 dark:border-slate-800 bg-slate-50 dark:bg-slate-900 flex items-center justify-between text-xs text-slate-500">
          <span>إجمالي التصنيفات: {allDomains.length} تخصصاً ومقرراً</span>
          <button
            onClick={onClose}
            className="px-4 py-2 bg-slate-200 dark:bg-slate-800 hover:bg-slate-300 text-slate-800 dark:text-slate-200 font-bold rounded-xl transition-colors"
          >
            إغلاق
          </button>
        </div>

      </div>
    </div>
  );
};

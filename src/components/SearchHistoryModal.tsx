import React, { useState, useEffect } from 'react';
import { 
  X, 
  History, 
  Search, 
  Trash2, 
  Clock, 
  ArrowRight, 
  BookOpen, 
  Languages, 
  Download,
  Calendar
} from 'lucide-react';
import { searchHistoryService, SearchHistoryEntry } from '../core/storage/SearchHistoryService';
import { ExportManager } from '../core/export/ExportManager';

interface SearchHistoryModalProps {
  isOpen: boolean;
  onClose: () => void;
  onSelectQuery: (query: string, type: 'dictionary' | 'translation') => void;
}

export const SearchHistoryModal: React.FC<SearchHistoryModalProps> = ({
  isOpen,
  onClose,
  onSelectQuery
}) => {
  const [entries, setEntries] = useState<SearchHistoryEntry[]>(searchHistoryService.getHistory());
  const [filterType, setFilterType] = useState<'all' | 'dictionary' | 'translation'>('all');
  const [filterQuery, setFilterQuery] = useState<string>('');

  useEffect(() => {
    return searchHistoryService.subscribe(() => {
      setEntries([...searchHistoryService.getHistory()]);
    });
  }, []);

  if (!isOpen) return null;

  const filteredEntries = entries.filter(e => {
    if (filterType !== 'all' && e.type !== filterType) return false;
    if (!filterQuery.trim()) return true;
    return (
      e.query.toLowerCase().includes(filterQuery.toLowerCase().trim()) ||
      e.category?.toLowerCase().includes(filterQuery.toLowerCase().trim())
    );
  });

  const handleExportHistory = () => {
    let txt = `=== سجل تاريخ البحث والترجمة - المترجم الطبي الذكي ===\n`;
    txt += `تاريخ التصدير: ${new Date().toLocaleString('ar-EG')}\n`;
    txt += `إجمالي العمليات: ${filteredEntries.length}\n\n`;
    filteredEntries.forEach((e, idx) => {
      txt += `${idx + 1}. [${e.type === 'dictionary' ? 'قاموس' : 'ترجمة'}] "${e.query}" - ${e.formattedDate} ${e.category ? `(${e.category})` : ''}\n`;
    });
    ExportManager.exportTextFile(txt, 'Medical_Search_History.txt');
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-5 bg-slate-900/60 backdrop-blur-xs animate-fadeIn">
      <div className="bg-white dark:bg-slate-900 rounded-2xl max-w-2xl w-full h-[80vh] flex flex-col shadow-2xl border border-slate-200 dark:border-slate-800 text-slate-900 dark:text-slate-100 overflow-hidden">
        
        {/* Header */}
        <div className="p-4 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between shrink-0 bg-slate-50 dark:bg-slate-900">
          <div className="flex items-center gap-2.5">
            <div className="p-2 rounded-xl bg-violet-100 dark:bg-violet-950 text-violet-600 dark:text-violet-400">
              <History className="w-5 h-5" />
            </div>
            <div>
              <h2 className="text-base font-bold flex items-center gap-2">
                <span>سجل تاريخ البحث والترجمة (Search History)</span>
                <span className="text-[11px] font-semibold px-2 py-0.5 rounded-full bg-violet-100 dark:bg-violet-950 text-violet-700 dark:text-violet-300">
                  {entries.length} استعلام
                </span>
              </h2>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                أرشيف الكلمات والمصطلحات والنصوص التي قمت بالبحث عنها أو ترجمتها مع التوقيت
              </p>
            </div>
          </div>
          <button 
            onClick={onClose}
            className="p-1.5 rounded-lg text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Search & Filter Bar */}
        <div className="p-3 border-b border-slate-100 dark:border-slate-800 bg-white dark:bg-slate-900 flex flex-col sm:flex-row gap-2 shrink-0">
          <div className="relative flex-1">
            <Search className="w-4 h-4 text-slate-400 absolute right-3 top-2.5" />
            <input
              type="text"
              value={filterQuery}
              onChange={(e) => setFilterQuery(e.target.value)}
              placeholder="ابحث في سجل التاريخ..."
              className="w-full pr-9 pl-3 py-1.5 text-xs bg-slate-50 dark:bg-slate-800 rounded-xl border border-slate-200 dark:border-slate-700 outline-none focus:border-violet-500"
            />
          </div>

          <div className="flex items-center gap-1 bg-slate-100 dark:bg-slate-800 p-0.5 rounded-xl text-xs">
            {[
              { id: 'all' as const, label: 'الكل' },
              { id: 'dictionary' as const, label: 'القاموس' },
              { id: 'translation' as const, label: 'الترجمة' }
            ].map(f => (
              <button
                key={f.id}
                onClick={() => setFilterType(f.id)}
                className={`px-3 py-1 rounded-lg font-bold transition-all ${
                  filterType === f.id
                    ? 'bg-white dark:bg-slate-700 text-violet-600 dark:text-violet-300 shadow-xs'
                    : 'text-slate-500'
                }`}
              >
                {f.label}
              </button>
            ))}
          </div>
        </div>

        {/* History Items List */}
        <div className="flex-1 p-4 overflow-y-auto space-y-2">
          {filteredEntries.map(item => (
            <div
              key={item.id}
              onClick={() => {
                onSelectQuery(item.query, item.type);
                onClose();
              }}
              className="p-3 bg-slate-50 dark:bg-slate-800/60 rounded-xl border border-slate-200 dark:border-slate-800 hover:border-violet-400 hover:shadow-sm cursor-pointer transition-all flex items-center justify-between gap-3 group"
            >
              <div className="flex items-center gap-3">
                <div className={`p-2 rounded-xl text-white ${
                  item.type === 'dictionary' ? 'bg-violet-600' : 'bg-blue-600'
                }`}>
                  {item.type === 'dictionary' ? <BookOpen className="w-4 h-4" /> : <Languages className="w-4 h-4" />}
                </div>

                <div>
                  <div className="text-xs sm:text-sm font-bold text-slate-800 dark:text-slate-100 group-hover:text-violet-600 transition-colors">
                    {item.query}
                  </div>
                  <div className="flex items-center gap-2 mt-0.5 text-[11px] text-slate-400">
                    <span className="flex items-center gap-1">
                      <Clock className="w-3 h-3 text-slate-400" />
                      <span>{item.formattedDate}</span>
                    </span>
                    {item.category && (
                      <>
                        <span>•</span>
                        <span className="text-violet-600 dark:text-violet-400 font-semibold">{item.category}</span>
                      </>
                    )}
                  </div>
                </div>
              </div>

              <div className="flex items-center gap-2" onClick={(e) => e.stopPropagation()}>
                <button
                  onClick={() => {
                    onSelectQuery(item.query, item.type);
                    onClose();
                  }}
                  className="px-2.5 py-1 bg-violet-50 dark:bg-violet-950/60 text-violet-700 dark:text-violet-300 rounded-lg text-xs font-bold hover:bg-violet-100 transition-colors"
                >
                  فتح واسترجاع
                </button>
                <button
                  onClick={() => searchHistoryService.deleteEntry(item.id)}
                  className="p-1.5 text-slate-400 hover:text-red-500 rounded-lg transition-colors"
                  title="حذف من السجل"
                >
                  <Trash2 className="w-4 h-4" />
                </button>
              </div>
            </div>
          ))}

          {filteredEntries.length === 0 && (
            <div className="text-center py-16 text-slate-400 text-xs">
              <History className="w-8 h-8 mx-auto mb-2 text-slate-300 dark:text-slate-700" />
              <p className="font-bold">لا توجد عمليات بحث مسجلة حالياً</p>
              <p className="mt-1 text-[11px]">أي بحث تجريه في القاموس أو شاشة الترجمة سيُحفظ هنا تلقائياً مع التوقيت</p>
            </div>
          )}
        </div>

        {/* Modal Footer */}
        <div className="p-3 border-t border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-900 flex items-center justify-between shrink-0">
          <button
            onClick={() => searchHistoryService.clearHistory(filterType === 'all' ? undefined : filterType)}
            disabled={filteredEntries.length === 0}
            className="text-xs text-red-500 hover:text-red-700 font-bold flex items-center gap-1.5 disabled:opacity-40"
          >
            <Trash2 className="w-3.5 h-3.5" />
            <span>مسح السجل المعروض</span>
          </button>

          <button
            onClick={handleExportHistory}
            disabled={filteredEntries.length === 0}
            className="px-3.5 py-1.5 bg-slate-200 dark:bg-slate-800 hover:bg-slate-300 text-slate-700 dark:text-slate-200 rounded-xl text-xs font-bold flex items-center gap-1.5 transition-colors disabled:opacity-40"
          >
            <Download className="w-3.5 h-3.5" />
            <span>تصدير السجل TXT</span>
          </button>
        </div>

      </div>
    </div>
  );
};

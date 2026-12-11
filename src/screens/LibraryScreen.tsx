import React, { useState, useEffect } from 'react';
import {
  BookMarked,
  Search,
  Filter,
  Trash2,
  ExternalLink,
  Download,
  Bookmark,
  BookmarkCheck,
  FileText,
  Image as ImageIcon,
  CheckCircle2,
  Clock,
  ChevronLeft
} from 'lucide-react';
import { LibraryItem } from '../types';
import { libraryStorage } from '../core/storage/LibraryStorage';
import { ExportManager } from '../core/export/ExportManager';

interface LibraryScreenProps {
  onNavigateTo: (screenKey: string, payload?: any) => void;
}

export const LibraryScreen: React.FC<LibraryScreenProps> = ({ onNavigateTo }) => {
  const [items, setItems] = useState<LibraryItem[]>(libraryStorage.getItems());
  const [searchQuery, setSearchQuery] = useState<string>('');
  const [selectedCategory, setSelectedCategory] = useState<string>('ALL');
  const [deleteConfirmId, setDeleteConfirmId] = useState<string | null>(null);

  useEffect(() => {
    return libraryStorage.subscribe(() => {
      setItems([...libraryStorage.getItems()]);
    });
  }, []);

  const categories = Array.from(new Set(items.map(i => i.category || 'عام')));

  const filteredItems = items.filter(i => {
    if (selectedCategory !== 'ALL' && i.category !== selectedCategory) return false;
    if (!searchQuery.trim()) return true;
    const q = searchQuery.toLowerCase().trim();
    return (
      i.title.toLowerCase().includes(q) ||
      i.category?.toLowerCase().includes(q) ||
      i.summary?.toLowerCase().includes(q)
    );
  });

  const handleOpenItem = (item: LibraryItem) => {
    if (item.type === 'image') {
      onNavigateTo('image_translate', {
        customImage: item.imageUrl,
        fileName: item.title
      });
    } else {
      onNavigateTo('document_translate', {
        initialFileId: item.id,
        initialFileName: item.title,
        initialFileType: item.type as any,
        initialRawContent: item.originalContent
      });
    }
  };

  const handleDeleteItem = (id: string) => {
    libraryStorage.deleteItem(id);
    setDeleteConfirmId(null);
  };

  const handleExportItem = (item: LibraryItem, e: React.MouseEvent) => {
    e.stopPropagation();
    ExportManager.exportEducationalPDF({
      title: item.title,
      originalText: item.originalContent,
      translatedText: item.translatedContent,
      summary: item.summary
    });
  };

  return (
    <div className="pb-24 pt-4 px-3 sm:px-6 max-w-5xl mx-auto animate-fadeIn">
      
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 mb-4">
        <div>
          <h2 className="text-xl font-extrabold text-slate-900 dark:text-white flex items-center gap-2">
            <BookMarked className="w-5 h-5 text-blue-600" />
            <span>مكتبتي وسجل المستندات المحفوظة</span>
          </h2>
          <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
            جميع الملازم والمحاضرات والصور والمخططات الطبية التي قمت بترجمتها وتنظيمها
          </p>
        </div>

        <div className="text-xs font-bold text-slate-500 bg-slate-100 dark:bg-slate-800 px-3 py-1.5 rounded-xl self-start sm:self-auto">
          إجمالي الملفات: {items.length}
        </div>
      </div>

      {/* Search & Category Filter */}
      <div className="bg-white dark:bg-slate-900 rounded-2xl p-4 border border-slate-200 dark:border-slate-800 mb-6 shadow-xs">
        <div className="relative mb-3">
          <Search className="w-4 h-4 text-slate-400 absolute right-3.5 top-3" />
          <input
            type="text"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="ابحث في ملفاتك وملازمك وملاحظاتك..."
            className="w-full pr-10 pl-4 py-2 bg-slate-50 dark:bg-slate-800 rounded-xl border border-slate-200 dark:border-slate-700 text-xs sm:text-sm font-medium outline-none focus:border-blue-500"
          />
        </div>

        {/* Category Pills */}
        <div className="flex items-center gap-1.5 overflow-x-auto pb-1 scrollbar-none text-xs">
          <button
            onClick={() => setSelectedCategory('ALL')}
            className={`px-3 py-1 rounded-xl font-bold shrink-0 transition-all ${
              selectedCategory === 'ALL'
                ? 'bg-blue-600 text-white shadow-xs'
                : 'bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 hover:bg-slate-200'
            }`}
          >
            الكل ({items.length})
          </button>
          {categories.map(cat => (
            <button
              key={cat}
              onClick={() => setSelectedCategory(cat)}
              className={`px-3 py-1 rounded-xl font-bold shrink-0 transition-all ${
                selectedCategory === cat
                  ? 'bg-blue-600 text-white shadow-xs'
                  : 'bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 hover:bg-slate-200'
              }`}
            >
              {cat}
            </button>
          ))}
        </div>
      </div>

      {/* File List Grid */}
      <div className="space-y-3">
        {filteredItems.map(item => (
          <div
            key={item.id}
            onClick={() => handleOpenItem(item)}
            className="bg-white dark:bg-slate-900 rounded-2xl p-4 border border-slate-200 dark:border-slate-800 hover:border-blue-300 hover:shadow-md transition-all cursor-pointer flex flex-col sm:flex-row sm:items-center justify-between gap-3 group"
          >
            <div className="flex items-start gap-3">
              <div className={`p-3 rounded-2xl text-white shrink-0 ${
                item.type === 'pdf'
                  ? 'bg-red-500'
                  : item.type === 'docx'
                  ? 'bg-blue-600'
                  : item.type === 'image'
                  ? 'bg-emerald-600'
                  : 'bg-purple-600'
              }`}>
                {item.type === 'image' ? <ImageIcon className="w-5 h-5" /> : <FileText className="w-5 h-5" />}
              </div>

              <div>
                <div className="flex items-center gap-2">
                  <h3 className="text-xs sm:text-sm font-bold text-slate-900 dark:text-white group-hover:text-blue-600 transition-colors">
                    {item.title}
                  </h3>
                  <span className="text-[10px] px-2 py-0.2 rounded-full bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 font-semibold">
                    {item.type.toUpperCase()}
                  </span>
                </div>

                <div className="flex items-center gap-2 text-[11px] text-slate-400 mt-1">
                  <span>المادة: {item.category}</span>
                  <span>•</span>
                  <span>أضيف بتاريخ: {item.dateAdded}</span>
                  {item.pageCount && (
                    <>
                      <span>•</span>
                      <span>{item.pageCount} صفحة</span>
                    </>
                  )}
                </div>

                {item.summary && (
                  <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-1.5 line-clamp-1">
                    {item.summary}
                  </p>
                )}
              </div>
            </div>

            {/* Actions & Status */}
            <div className="flex items-center justify-between sm:justify-end gap-3 pt-3 sm:pt-0 border-t sm:border-t-0 border-slate-100 dark:border-slate-800">
              
              <div className="flex items-center gap-2 text-xs">
                <span className={`px-2.5 py-1 rounded-full text-[11px] font-bold ${
                  item.progressPercent === 100
                    ? 'bg-emerald-50 dark:bg-emerald-950/60 text-emerald-700 dark:text-emerald-300'
                    : 'bg-blue-50 dark:bg-blue-950/60 text-blue-700 dark:text-blue-300'
                }`}>
                  {item.progressPercent}% {item.progressPercent === 100 ? 'مكتمل' : 'قيد المتابعة'}
                </span>
              </div>

              <div className="flex items-center gap-1.5" onClick={(e) => e.stopPropagation()}>
                <button
                  onClick={(e) => {
                    e.stopPropagation();
                    libraryStorage.toggleFavorite(item.id);
                  }}
                  className="p-2 text-slate-400 hover:text-amber-500 rounded-lg hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors"
                  title="المفضلة"
                >
                  {item.isFavorite ? (
                    <BookmarkCheck className="w-4 h-4 text-amber-500 fill-amber-500" />
                  ) : (
                    <Bookmark className="w-4 h-4" />
                  )}
                </button>

                <button
                  onClick={(e) => handleExportItem(item, e)}
                  className="p-2 text-slate-400 hover:text-blue-600 rounded-lg hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors"
                  title="تصدير المستند كملف PDF"
                >
                  <Download className="w-4 h-4" />
                </button>

                <button
                  onClick={(e) => {
                    e.stopPropagation();
                    setDeleteConfirmId(item.id);
                  }}
                  className="p-2 text-slate-400 hover:text-red-600 rounded-lg hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors"
                  title="حذف الملف"
                >
                  <Trash2 className="w-4 h-4" />
                </button>
              </div>

            </div>
          </div>
        ))}

        {filteredItems.length === 0 && (
          <div className="text-center py-12 bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800">
            <BookMarked className="w-8 h-8 text-slate-300 mx-auto mb-2" />
            <div className="text-xs font-bold text-slate-600 dark:text-slate-300">لا توجد ملفات تطابق البحث</div>
            <p className="text-[11px] text-slate-400 mt-1">ابدأ برفع ملف أو ترجمة صفحة لحفظها في مكتبتك</p>
          </div>
        )}
      </div>

      {/* Delete Confirmation Modal */}
      {deleteConfirmId && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/60 backdrop-blur-xs">
          <div className="bg-white dark:bg-slate-900 rounded-2xl max-w-sm w-full p-6 shadow-2xl border border-slate-200 dark:border-slate-800 text-slate-900 dark:text-white text-center">
            <Trash2 className="w-8 h-8 text-red-500 mx-auto mb-3" />
            <h3 className="text-sm font-bold mb-1">تأكيد حذف الملف</h3>
            <p className="text-xs text-slate-500 dark:text-slate-400 mb-5">
              هل أنت متأكد من رغبتك في حذف هذا المستند من مكتبتك؟ لا يمكن التراجع عن هذه الخطوة.
            </p>
            <div className="flex gap-2">
              <button
                onClick={() => handleDeleteItem(deleteConfirmId)}
                className="flex-1 py-2.5 bg-red-600 hover:bg-red-700 text-white font-bold rounded-xl text-xs transition-colors"
              >
                تأكيد الحذف
              </button>
              <button
                onClick={() => setDeleteConfirmId(null)}
                className="flex-1 py-2.5 bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300 font-bold rounded-xl text-xs"
              >
                إلغاء
              </button>
            </div>
          </div>
        </div>
      )}

    </div>
  );
};

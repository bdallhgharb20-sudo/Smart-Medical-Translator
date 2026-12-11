import React from 'react';
import { MessageSquareHeart } from 'lucide-react';

interface FloatingAIChatButtonProps {
  visible: boolean;
  onClick: () => void;
}

export const FloatingAIChatButton: React.FC<FloatingAIChatButtonProps> = ({
  visible,
  onClick
}) => {
  if (!visible) return null;

  return (
    <button
      type="button"
      onClick={onClick}
      aria-label="فتح الدردشة الطبية مع الذكاء الاصطناعي"
      title="مساعد الترجمة والشرح والتطبيق (Gemini & ChatGPT)"
      className="fixed bottom-20 left-4 z-40 min-w-[52px] min-h-[52px] px-3.5 py-2.5 rounded-2xl bg-gradient-to-tr from-blue-600 via-indigo-600 to-cyan-600 hover:from-blue-700 hover:to-cyan-700 text-white shadow-xl shadow-blue-600/30 border border-white/20 flex items-center gap-2 transition-transform hover:scale-105 active:scale-95 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sky-400"
    >
      <MessageSquareHeart className="w-5 h-5 shrink-0" />
      <span className="hidden sm:inline text-xs font-extrabold whitespace-nowrap">
        الدردشة الطبية AI
      </span>
    </button>
  );
};

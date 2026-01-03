import React, { useRef, useEffect } from 'react';
import { motion } from 'framer-motion';

type ChatInputBarProps = {
  value: string;
  placeholder?: string;
  onChange: (val: string) => void;
  onSend: () => void;
  loading?: boolean;
  disabled?: boolean;
  maxRows?: number;
  className?: string;
};

export const ChatInputBar: React.FC<ChatInputBarProps> = ({
  value,
  placeholder = 'Введите сообщение...',
  onChange,
  onSend,
  loading = false,
  disabled = false,
  maxRows = 3,
  className = '',
}) => {
  const textareaRef = useRef<HTMLTextAreaElement>(null);

  const handleKeyDown = (e: React.KeyboardEvent<HTMLTextAreaElement>) => {
    if (e.key === 'Enter' && !e.shiftKey) {
      e.preventDefault();
      if (value.trim().length > 0 && !loading && !disabled) {
        onSend();
      }
    }
  };

  useEffect(() => {
    if (textareaRef.current) {
      textareaRef.current.style.height = 'auto';
      textareaRef.current.style.height = `${Math.min(
        textareaRef.current.scrollHeight,
        maxRows * 24 + 20 // approx height calculation
      )}px`;
    }
  }, [value, maxRows]);

  return (
    <div
      className={`relative flex items-end gap-2 p-3 rounded-2xl bg-[#111111] border border-white/5 backdrop-blur-md shadow-lg transition-all duration-300 focus-within:border-sheriff-accent/50 focus-within:ring-2 focus-within:ring-sheriff-accent/40 ${className}`}
    >
      <textarea
        ref={textareaRef}
        value={value}
        onChange={(e) => onChange(e.target.value)}
        onKeyDown={handleKeyDown}
        placeholder={placeholder}
        disabled={disabled || loading}
        rows={1}
        className="flex-1 bg-transparent text-white placeholder:text-sheriff-text-secondary text-base px-2 py-2 focus:outline-none resize-none overflow-y-auto max-h-[120px] scrollbar-hide leading-relaxed"
        style={{ minHeight: '48px' }}
      />

      <motion.button
        whileHover={!disabled && !loading ? { scale: 1.05 } : {}}
        whileTap={!disabled && !loading ? { scale: 0.95 } : {}}
        onClick={onSend}
        disabled={disabled || loading || value.trim().length === 0}
        className={`flex-shrink-0 h-11 w-11 rounded-full flex items-center justify-center transition-all duration-300 ${
          value.trim().length > 0 && !loading && !disabled
            ? 'bg-sheriff-accent text-black shadow-lg shadow-sheriff-accent/20'
            : 'bg-white/5 text-sheriff-muted cursor-not-allowed'
        }`}
      >
        {loading ? (
          <div className="h-5 w-5 border-2 border-slate-900/30 border-t-slate-900 rounded-full animate-spin" />
        ) : (
          <svg
            xmlns="http://www.w3.org/2000/svg"
            viewBox="0 0 24 24"
            fill="currentColor"
            className="w-5 h-5 ml-0.5"
          >
            <path d="M3.478 2.405a.75.75 0 00-.926.94l2.432 7.905H13.5a.75.75 0 010 1.5H4.984l-2.432 7.905a.75.75 0 00.926.94 60.519 60.519 0 0018.445-8.986.75.75 0 000-1.218A60.517 60.517 0 003.478 2.405z" />
          </svg>
        )}
      </motion.button>
    </div>
  );
};


import React from 'react';

interface RoundedInputProps extends React.InputHTMLAttributes<HTMLInputElement> {
  label?: string;
  error?: string;
}

export const RoundedInput: React.FC<RoundedInputProps> = ({
  label,
  error,
  className = '',
  ...props
}) => {
  return (
    <div className="w-full">
      {label && (
        <label className="block text-xs text-text-secondary mb-2 uppercase tracking-wider font-medium">
          {label}
        </label>
      )}
      <input
        {...props}
        className={`w-full px-4 py-3 rounded-[18px] bg-white/10 backdrop-blur-[24px] text-white/90 placeholder-white/40 font-normal tracking-[-0.01em] leading-[1.45] shadow-[inset_0_1px_1px_rgba(255,255,255,0.25),_0_12px_30px_rgba(0,0,0,0.35)] outline-none transition-all duration-200 ease-out focus:bg-white/14 ${className}`}
      />
      {error && <p className="mt-1 text-xs text-red-400">{error}</p>}
    </div>
  );
};

interface RoundedTextAreaProps extends React.TextareaHTMLAttributes<HTMLTextAreaElement> {
  label?: string;
  error?: string;
  minHeight?: string;
}

export const RoundedTextArea: React.FC<RoundedTextAreaProps> = ({
  label,
  error,
  minHeight = '100px',
  className = '',
  ...props
}) => {
  return (
    <div className="w-full">
      {label && (
        <label className="block text-xs text-text-secondary mb-2 uppercase tracking-wider font-medium">
          {label}
        </label>
      )}
      <textarea
        {...props}
        style={{ minHeight }}
        className={`w-full min-h-[96px] px-4 py-3 rounded-[18px] bg-white/10 backdrop-blur-[24px] text-white/90 placeholder-white/40 font-normal tracking-[-0.01em] leading-[1.45] shadow-[inset_0_1px_1px_rgba(255,255,255,0.25),_0_12px_30px_rgba(0,0,0,0.35)] outline-none transition-all duration-200 focus:bg-white/14 resize-none ${className}`}
      />
      {error && <p className="mt-1 text-xs text-red-400">{error}</p>}
    </div>
  );
};
























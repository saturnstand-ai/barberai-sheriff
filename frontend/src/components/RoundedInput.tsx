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
        className={`w-full rounded-[var(--radius-lg)] bg-card-bg border border-border-subtle text-text-primary placeholder:text-text-secondary/60 px-4 py-3 text-sm focus:outline-none focus:border-accent/80 transition-all disabled:opacity-50 disabled:cursor-not-allowed ${className}`}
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
        className={`w-full rounded-[var(--radius-lg)] bg-card-bg border border-border-subtle text-text-primary placeholder:text-text-secondary/60 px-4 py-3 text-sm focus:outline-none focus:border-accent/80 transition-all resize-none disabled:opacity-50 disabled:cursor-not-allowed ${className}`}
      />
      {error && <p className="mt-1 text-xs text-red-400">{error}</p>}
    </div>
  );
};
























import React, { useState } from 'react';
import { motion } from 'framer-motion';
import { X, Image as ImageIcon } from 'lucide-react';

interface PhotoUploaderProps {
  onPhotoSelect: (file: File | null) => void;
  preview: string | null;
  title?: string;
  subtitle?: string;
  icon?: React.ReactNode;
}

export const PhotoUploader: React.FC<PhotoUploaderProps> = ({
  onPhotoSelect,
  preview,
  title = 'Загрузите фото',
  subtitle = 'JPG или PNG, до 10 МБ',
  icon,
}) => {
  const [dragActive, setDragActive] = useState(false);
  const [isCompressing] = useState(false);
  const [inputKey, setInputKey] = useState(0);

  const handleFileChange = (event: React.ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    event.target.value = '';
    setInputKey(prev => prev + 1);
    if (file) {
      onPhotoSelect(file);
    }
  };

  const startDrag = (event: React.DragEvent) => {
    event.preventDefault();
    event.stopPropagation();
    if (event.type === 'dragenter' || event.type === 'dragover') {
      setDragActive(true);
    } else if (event.type === 'dragleave') {
      setDragActive(false);
    }
  };

  const handleDrop = (event: React.DragEvent) => {
    event.preventDefault();
    event.stopPropagation();
    setDragActive(false);
    const file = event.dataTransfer.files?.[0];
    if (file) {
      onPhotoSelect(file);
    }
  };

  const clearPhoto = () => {
    setInputKey(prev => prev + 1);
    onPhotoSelect(null);
  };

  return (
    <div className="space-y-4">
      <input
        key={inputKey}
        id="photo-input"
        type="file"
        accept="image/jpeg,image/png"
        onChange={handleFileChange}
        className="sr-only"
      />

      {isCompressing ? (
        <motion.div
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          className="rounded-2xl border border-white/12 bg-[linear-gradient(160deg,#101014_0%,#0C0C0F_50%,#0B0B0D_100%)] p-8 text-center shadow-[inset_0_1px_0_rgba(255,255,255,0.06),inset_0_-3px_10px_rgba(0,0,0,0.45),0_10px_30px_rgba(0,0,0,0.38)] relative overflow-hidden"
        >
          <div className="absolute inset-x-3 top-0 h-px bg-gradient-to-r from-transparent via-white/12 to-transparent" />
          <div className="flex flex-col items-center gap-3">
            <div className="w-12 h-12 rounded-full border border-white/15 bg-black/40 flex items-center justify-center shadow-[inset_0_1px_2px_rgba(255,255,255,0.08)]">
              <div className="w-8 h-8 rounded-full border-2 border-white/40 border-t-transparent animate-spin" />
            </div>
            <p className="text-sm text-white/70 font-medium">Загрузка фото...</p>
          </div>
        </motion.div>
      ) : preview ? (
        <motion.div
          initial={{ opacity: 0.8, scale: 0.97 }}
          animate={{ opacity: 1, scale: 1 }}
          className="relative rounded-2xl overflow-hidden shadow-[0_8px_22px_rgba(0,0,0,0.45),0_16px_42px_rgba(0,0,0,0.32)] border border-white/12 bg-[#0B0B0D]"
        >
          <div className="absolute inset-x-2 top-0 h-[1px] bg-gradient-to-r from-transparent via-white/16 to-transparent" />
          <img
            src={preview}
            alt="Предпросмотр"
            className="w-full h-80 object-cover"
            loading="lazy"
            decoding="async"
          />
          <div className="absolute inset-0 bg-gradient-to-t from-black/70 via-transparent to-black/18 pointer-events-none shadow-[inset_0_1px_1px_rgba(0,0,0,0.28)]" />
          <button
            onClick={(e) => {
              e.stopPropagation();
              e.preventDefault();
              clearPhoto();
            }}
            className="absolute top-4 right-4 bg-white/14 text-white rounded-full w-9 h-9 flex items-center justify-center hover:bg-white/22 transition-colors z-20 border border-white/14 shadow-[0_10px_26px_rgba(0,0,0,0.35),inset_0_1px_0_rgba(255,255,255,0.1)]"
          >
            <X size={16} strokeWidth={1.8} />
          </button>
        </motion.div>
      ) : (
        <label htmlFor="photo-input">
          <motion.div
            whileHover={{ y: -1 }}
            whileTap={{ scale: 0.96, transition: { duration: 0.15, ease: [0.25, 0.1, 0.25, 1] } }}
            onDragEnter={startDrag}
            onDragLeave={startDrag}
            onDragOver={startDrag}
            onDrop={handleDrop}
            className="rounded-2xl border border-white/12 p-9 text-center transition-all duration-180 cursor-pointer relative overflow-hidden"
            style={{
              background: 'linear-gradient(160deg, #0F0F13 0%, #0C0C0F 45%, #0A0A0D 100%)',
              boxShadow: dragActive
                ? 'inset 0 1px 0 rgba(255,255,255,0.1), inset 0 -3px 10px rgba(0,0,0,0.5), 0 10px 26px rgba(0,0,0,0.46), 0 0 0 1px rgba(255,255,255,0.12)'
                : 'inset 0 1px 0 rgba(255,255,255,0.06), inset 0 -2px 8px rgba(0,0,0,0.45), 0 8px 22px rgba(0,0,0,0.38)',
              transition: 'all 0.18s cubic-bezier(0.25, 0.1, 0.25, 1)'
            }}
          >
            <div className="absolute inset-x-3 top-0 h-[1px] bg-gradient-to-r from-transparent via-white/[0.14] to-transparent" />
            {dragActive && (
              <div className="absolute inset-0 bg-[radial-gradient(circle_at_center,rgba(255,255,255,0.06)_0%,transparent_75%)]" />
            )}
            <div className="flex flex-col items-center gap-4 relative z-10">
              <div className="w-16 h-16 rounded-xl bg-[linear-gradient(145deg,#111116,#0C0C0F)] flex items-center justify-center shadow-[inset_0_1px_2px_rgba(255,255,255,0.08),inset_0_-2px_6px_rgba(0,0,0,0.4),0_10px_26px_rgba(0,0,0,0.35)] border border-white/10">
                {icon || (
                  <ImageIcon size={32} strokeWidth={1.4} className="text-white/70" /> 
                )}
              </div>
              <div className="space-y-1.5">
                <h4 className="text-base font-semibold text-white/90 tracking-tight drop-shadow-[0_1px_2px_rgba(0,0,0,0.35)]">{title}</h4>
                <p className="text-sm text-white/60 tracking-tight">{subtitle}</p>
              </div>
            </div>
          </motion.div>
        </label>
      )}
    </div>
  );
};

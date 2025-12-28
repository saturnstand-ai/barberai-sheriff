import React, { useRef, useState } from 'react';
import { motion } from 'framer-motion';

interface PhotoUploaderProps {
  onPhotoSelect: (file: File | null) => void;
  preview: string | null;
}

export const PhotoUploader: React.FC<PhotoUploaderProps> = ({
  onPhotoSelect,
  preview,
}) => {
  const fileInputRef = useRef<HTMLInputElement>(null);
  const [dragActive, setDragActive] = useState(false);

  const handleFileChange = (event: React.ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    if (file) onPhotoSelect(file);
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
    if (file && file.type.startsWith('image/')) onPhotoSelect(file);
  };

  const clearPhoto = () => {
    if (fileInputRef.current) fileInputRef.current.value = '';
    onPhotoSelect(null);
  };

  return (
    <div className="space-y-4">
      <input
        ref={fileInputRef}
        type="file"
        accept="image/jpeg,image/png,image/jpg"
        onChange={handleFileChange}
        className="hidden"
      />

      {preview ? (
        <motion.div
          initial={{ opacity: 0.8, scale: 0.95 }}
          animate={{ opacity: 1, scale: 1 }}
          className="relative rounded-[32px] overflow-hidden shadow-[0_30px_80px_rgba(0,0,0,0.55)] border border-white/10"
        >
          <img
            src={preview}
            alt="Предпросмотр"
            className="w-full h-80 object-cover transition-transform duration-700 hover:scale-105"
            loading="lazy"
            decoding="async"
          />
          <div className="absolute inset-0 bg-gradient-to-t from-black/70 via-transparent to-black/20 pointer-events-none" />
          <button
            onClick={(e) => {
              e.stopPropagation();
              e.preventDefault();
              clearPhoto();
            }}
            className="absolute top-4 right-4 bg-black/60 text-white rounded-full p-2 hover:bg-red-500/80 transition-colors z-20"
          >
            ✕
          </button>
        </motion.div>
      ) : (
        <motion.div
          whileHover={{ scale: 1.01 }}
          whileTap={{ scale: 0.99 }}
          onDragEnter={startDrag}
          onDragLeave={startDrag}
          onDragOver={startDrag}
          onDrop={handleDrop}
          onClick={() => fileInputRef.current?.click()}
          className={`rounded-[28px] border-2 border-dashed p-8 text-center transition-all cursor-pointer relative overflow-hidden ${
            dragActive ? 'border-amber-400 bg-amber-400/10' : 'border-white/20 hover:border-white/40 hover:bg-white/5'
          }`}
        >
          <div className="flex flex-col items-center gap-3 relative z-10">
            <div className="w-16 h-16 rounded-full bg-white/10 flex items-center justify-center text-amber-300 text-3xl shadow-lg">
              📸
            </div>
            <h4 className="text-lg font-semibold text-white">Загрузите селфи</h4>
            <p className="text-sm text-white/60">
              Хорошо освещённое фото, без шапки/очков. Можно перетащить файл сюда.
            </p>
          </div>
        </motion.div>
      )}
    </div>
  );
};

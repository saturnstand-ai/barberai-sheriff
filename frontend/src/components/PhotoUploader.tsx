import React, { useRef, useState } from 'react';
import { motion } from 'framer-motion';
import { compressImage, getImageDimensions, isValidImageType } from '../utils/imageCompression';
import toast from 'react-hot-toast';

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
  const [isCompressing, setIsCompressing] = useState(false);

  const resetInput = () => {
    if (fileInputRef.current) {
      fileInputRef.current.value = '';
    }
  };

  const handleFileChange = async (event: React.ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    resetInput(); // allow re-uploading the same file
    if (file) {
      await processFile(file);
    }
  };

  const processFile = async (file: File) => {
    // Reset previous state before new upload
    onPhotoSelect(null);
    setIsCompressing(false);

    if (!isValidImageType(file)) {
      toast.error('Этот формат файла не поддерживается.\nПожалуйста, используйте JPG или PNG.');
      return;
    }

    // Validate dimensions for too-small photos
    try {
      const { width, height } = await getImageDimensions(file);
      if (width < 400 || height < 400) {
        toast.error('Это фото слишком маленькое.\nДля лучшего результата выберите более чёткое изображение.');
        return;
      }
    } catch (error) {
      console.error('Dimension check failed:', error);
      toast.error('Мы не смогли проверить размеры фото.\nПопробуйте другое изображение.');
      return;
    }

    setIsCompressing(true);
    try {
      const compressedFile = await compressImage(file);
      const newFile = new File(
        [compressedFile],
        `photo_${Date.now()}.jpg`,
        {
          type: compressedFile.type || 'image/jpeg',
          lastModified: Date.now(),
        }
      );
      onPhotoSelect(newFile);
      resetInput();
    } catch (error) {
      console.error('Compression failed:', error);
      toast.error('Возникла сложность с обработкой этого фото.\nПожалуйста, выберите другое изображение.');
      onPhotoSelect(null);
    } finally {
      setIsCompressing(false);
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

  const handleDrop = async (event: React.DragEvent) => {
    event.preventDefault();
    event.stopPropagation();
    setDragActive(false);
    const file = event.dataTransfer.files?.[0];
    resetInput();
    onPhotoSelect(null);
    setIsCompressing(false);
    if (!file) return;

    if (!file.type.startsWith('image/')) {
      toast.error('Этот файл не похож на фото.\nПожалуйста, используйте JPG или PNG.');
      return;
    }

    if (file) {
      await processFile(file);
    }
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

      {isCompressing ? (
        <motion.div
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          className="rounded-[28px] border-2 border-dashed border-amber-400/50 bg-amber-400/5 p-8 text-center"
        >
          <div className="flex flex-col items-center gap-3">
            <div className="w-16 h-16 rounded-full bg-amber-400/20 flex items-center justify-center">
              <div className="w-8 h-8 border-3 border-amber-400 border-t-transparent rounded-full animate-spin" />
            </div>
            <p className="text-sm text-amber-300">Оптимизация фото...</p>
          </div>
        </motion.div>
      ) : preview ? (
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
          </div>
        </motion.div>
      )}
    </div>
  );
};


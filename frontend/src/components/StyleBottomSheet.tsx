import React, { useCallback, useState } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { PhotoUploader } from './PhotoUploader';
import { getHairstyleConfig } from '../config/hairstyles';
import type { Style } from '../types';

interface StyleBottomSheetProps {
  style: Style | null;
  isOpen: boolean;
  onClose: () => void;
  onStartGeneration: (styleId: string, photo: File) => void;
}

export const StyleBottomSheet: React.FC<StyleBottomSheetProps> = ({
  style,
  isOpen,
  onClose,
  onStartGeneration,
}) => {
  const [photoPreview, setPhotoPreview] = useState<string | null>(null);

  const config = style ? getHairstyleConfig(style.id) : null;

  const handlePhotoSelect = useCallback((file: File | null) => {
    if (!file) {
      setPhotoPreview(null);
      return;
    }
    
    const reader = new FileReader();
    reader.onloadend = () => {
      setPhotoPreview(reader.result as string);
      if (style) {
        onStartGeneration(style.id, file);
        setPhotoPreview(null);
        onClose();
      }
    };
    reader.readAsDataURL(file);
  }, [style, onStartGeneration, onClose]);

  const handleClose = () => {
    setPhotoPreview(null);
    onClose();
  };

  return (
    <AnimatePresence>
      {isOpen && style && (
        <>
          {/* Backdrop */}
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.2 }}
            className="fixed inset-0 bg-black/60 backdrop-blur-sm z-50"
            onClick={handleClose}
            style={{ touchAction: 'none' }}
          />

          {/* Bottom Sheet */}
          <motion.div
            initial={{ y: '100%' }}
            animate={{ y: 0 }}
            exit={{ y: '100%' }}
            transition={{ type: 'spring', damping: 30, stiffness: 300 }}
            className="fixed bottom-0 left-0 right-0 z-50 bg-sheriff-bg-elevated rounded-t-3xl border-t border-sheriff-border max-h-[85vh] overflow-hidden"
            style={{ touchAction: 'pan-y' }}
          >
            {/* Handle */}
            <div className="flex justify-center pt-3 pb-2">
              <div className="w-10 h-1 bg-white/20 rounded-full" />
            </div>

            {/* Content */}
            <div className="px-5 pb-8 overflow-y-auto max-h-[calc(85vh-40px)]" style={{ touchAction: 'pan-y' }}>
              {/* Header with image */}
              <div className="flex gap-4 mb-5">
                {/* Style Preview Image */}
                {config?.previewImage && (
                  <div className="w-24 h-32 rounded-xl overflow-hidden flex-shrink-0 border border-sheriff-border">
                    <img
                      src={config.previewImage}
                      alt={config.title}
                      className="w-full h-full object-cover"
                    />
                  </div>
                )}

                {/* Style Info */}
                <div className="flex-1 min-w-0">
                  <h2 className="text-xl font-bold text-white mb-1">{config?.title || style.title}</h2>
                  <p className="text-sm text-sheriff-text-secondary mb-2">
                    {config?.shortDescription || style.prompt_hint}
                  </p>
                  
                  {/* Tags */}
                  {config?.tags && config.tags.length > 0 && (
                    <div className="flex flex-wrap gap-1.5">
                      {config.tags.slice(0, 3).map((tag) => (
                        <span
                          key={tag}
                          className="px-2 py-0.5 text-[10px] bg-sheriff-accent/10 text-sheriff-accent rounded-full border border-sheriff-accent/20"
                        >
                          {tag}
                        </span>
                      ))}
                    </div>
                  )}
                </div>
              </div>

              {/* Description */}
              {config?.description && (
                <p className="text-sm text-sheriff-text-secondary mb-5 leading-relaxed">
                  {config.description}
                </p>
              )}

              {/* Photo Uploader */}
              <PhotoUploader
                onPhotoSelect={handlePhotoSelect}
                preview={photoPreview}
              />
            </div>
          </motion.div>
        </>
      )}
    </AnimatePresence>
  );
};


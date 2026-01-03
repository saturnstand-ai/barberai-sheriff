import React, { useState, useEffect, memo, useCallback } from 'react';
import { motion } from 'framer-motion';
import type { Style } from '../types';
import type { HairLength, HairVibe } from '../config/hairstyles';
import { Scissors } from 'lucide-react';
import { useLiteModeContext } from '../hooks/useLiteMode';

interface StyleCardProps {
    style: Style;
    isSelected?: boolean;
    onSelect: (styleId: string) => void;
    previewImage?: string;
    showImage?: boolean;
    shortDescription?: string;
    variations?: string;
    length?: HairLength;
    vibe?: HairVibe;
    tags?: string[];
}

// Фиксированные размеры для изображений (предотвращает layout shift)
const IMAGE_WIDTH = 400;
const IMAGE_HEIGHT = 192;

const StyleCardComponent: React.FC<StyleCardProps> = ({
    style,
    isSelected = false,
    onSelect,
    previewImage,
    showImage = true,
    shortDescription,
    variations,
}) => {
    const [imageError, setImageError] = useState(false);
    const [imageLoaded, setImageLoaded] = useState(false);
    const { isLiteMode, prefersReducedMotion } = useLiteModeContext();

    // Мемоизируем обработчик клика
    const handleSelect = useCallback(() => {
        onSelect(style.id);
    }, [onSelect, style.id]);

    useEffect(() => {
        setImageError(false);
        setImageLoaded(false);
    }, [previewImage]);

    // Определяем анимации в зависимости от lite mode
    const shouldAnimate = !isLiteMode && !prefersReducedMotion;
    const hoverAnimation = shouldAnimate ? { scale: 1.02, y: -2 } : {};
    const tapAnimation = shouldAnimate ? { scale: 0.97 } : {};

    // Grid / Compact view without image (text only)
    if (!showImage) {
        return (
            <motion.div
                onClick={handleSelect}
                whileHover={hoverAnimation}
                whileTap={tapAnimation}
                className={`
                    relative cursor-pointer rounded-2xl border overflow-hidden 
                    transition-colors duration-200 ease-out flex flex-col p-4 min-h-[130px] justify-between
                    bg-sheriff-bg-elevated
                    ${isSelected 
                        ? 'border-sheriff-accent/70 ring-2 ring-sheriff-accent/40' 
                        : 'border-sheriff-border hover:border-sheriff-border-hover'
                    }
                    ${!isLiteMode ? 'shadow-[0_0_30px_rgba(212,175,55,0.2)]' : ''}
                `}
            >
                {/* Glow effect on selected - только в обычном режиме */}
                {isSelected && !isLiteMode && (
                    <div className="pointer-events-none absolute inset-0 rounded-2xl bg-gradient-to-br from-sheriff-accent/10 to-transparent" />
                )}

                <div className="flex justify-between items-start mb-2 relative z-10">
                    <div 
                        className={`w-9 h-9 rounded-full flex items-center justify-center transition-colors duration-200 ${
                            isSelected 
                                ? 'bg-sheriff-accent/20 text-sheriff-accent' 
                                : 'bg-white/5 text-sheriff-muted'
                        }`}
                    >
                        <Scissors size={18} />
                    </div>
                    {isSelected && (
                        <div className="w-5 h-5 rounded-full bg-sheriff-accent flex items-center justify-center text-black text-xs font-bold">
                            ✔
                        </div>
                    )}
                </div>

                <div className="relative z-10">
                    <h3 className={`text-base font-bold mb-1 ${isSelected ? 'text-sheriff-accent' : 'text-white'}`}>
                        {style.title}
                    </h3>
                    {shortDescription && (
                        <p className={`text-xs line-clamp-2 leading-relaxed ${isSelected ? 'text-sheriff-accent/80' : 'text-sheriff-text-secondary'}`}>
                            {shortDescription}
                        </p>
                    )}
                    {variations && (
                        <p className="text-[10px] text-sheriff-muted mt-1.5 italic line-clamp-1">
                            {variations}
                        </p>
                    )}
                </div>
            </motion.div>
        );
    }

    // Default card with image (Main screen recommendations)
    return (
        <motion.div
            onClick={handleSelect}
            whileHover={hoverAnimation}
            whileTap={tapAnimation}
            className={`
                relative cursor-pointer rounded-2xl border overflow-hidden 
                transition-colors duration-200 ease-out
                bg-sheriff-bg-elevated
                ${isSelected 
                    ? 'border-sheriff-accent/70 ring-2 ring-sheriff-accent/40' 
                    : 'border-sheriff-border hover:border-sheriff-border-hover'
                }
            `}
        >
            {/* Selected glow overlay - только в обычном режиме */}
            {isSelected && !isLiteMode && (
                <div className="pointer-events-none absolute inset-0 rounded-2xl bg-gradient-to-br from-sheriff-accent/15 to-transparent z-20" />
            )}

            {/* Preview Image - фиксированные размеры для предотвращения layout shift */}
            <div className="relative w-full h-48 bg-sheriff-bg overflow-hidden group">
                {previewImage && !imageError ? (
                    <>
                        <img
                            src={previewImage}
                            alt={style.title}
                            width={IMAGE_WIDTH}
                            height={IMAGE_HEIGHT}
                            loading="lazy"
                            decoding="async"
                            className={`w-full h-full object-cover object-center transition-opacity duration-300 ${
                                imageLoaded ? 'opacity-100' : 'opacity-0'
                            } ${isSelected ? 'brightness-110' : 'brightness-90'}`}
                            onLoad={() => setImageLoaded(true)}
                            onError={() => setImageError(true)}
                        />
                        {!imageLoaded && (
                            <div className="absolute inset-0 flex items-center justify-center bg-sheriff-bg">
                                <div className="w-8 h-8 border-2 border-sheriff-accent/30 border-t-sheriff-accent rounded-full animate-spin" />
                            </div>
                        )}
                    </>
                ) : (
                    <div className="absolute inset-0 flex flex-col items-center justify-center text-sheriff-muted bg-sheriff-bg">
                        <Scissors size={32} className="mb-2 opacity-50" />
                        <span className="text-xs text-sheriff-muted">{style.title}</span>
                    </div>
                )}
                
                {/* Gradient overlay */}
                <div className="absolute inset-0 bg-gradient-to-t from-black via-black/50 to-transparent opacity-90" />

                {/* Content Overlay */}
                <div className="absolute bottom-0 left-0 right-0 p-4 z-10">
                    <div className="flex items-start justify-between gap-3">
                        <div className="flex-1">
                            <h3 className={`text-lg font-bold mb-1 ${isSelected ? 'text-sheriff-accent' : 'text-white'}`}>
                                {style.title}
                            </h3>
                            {shortDescription && (
                                <p className={`text-xs line-clamp-2 leading-relaxed ${isSelected ? 'text-sheriff-accent/80' : 'text-sheriff-text-secondary'}`}>
                                    {shortDescription}
                                </p>
                            )}
                            {variations && (
                                <p className="text-[10px] text-sheriff-muted mt-1 italic line-clamp-1">
                                    {variations}
                                </p>
                            )}
                        </div>
                        <div
                            className={`w-6 h-6 rounded-full border-2 flex items-center justify-center transition-colors duration-200 flex-shrink-0 ${
                                isSelected 
                                    ? 'border-sheriff-accent bg-sheriff-accent text-black text-xs font-bold' 
                                    : 'border-sheriff-muted text-sheriff-muted'
                            }`}
                        >
                            {isSelected ? '✔' : ''}
                        </div>
                    </div>
                </div>

            </div>
        </motion.div>
    );
};

// Мемоизируем компонент для предотвращения лишних ре-рендеров
export const StyleCard = memo(StyleCardComponent);


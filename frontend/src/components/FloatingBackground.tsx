import React, { memo } from 'react';
import { motion } from 'framer-motion';
import { useLiteModeContext } from '../hooks/useLiteMode';

const FloatingBackgroundComponent: React.FC = () => {
    const { isLiteMode, prefersReducedMotion } = useLiteModeContext();

    // В lite mode рендерим только статические элементы без анимаций
    if (isLiteMode || prefersReducedMotion) {
        return (
            <div className="fixed inset-0 -z-10 overflow-hidden pointer-events-none">
                {/* Статические градиенты без анимаций */}
                <div 
                    className="absolute -right-[10%] top-[5%] h-[300px] w-[300px] rounded-full bg-amber-400/3"
                    style={{ filter: 'blur(60px)' }}
                />
                <div 
                    className="absolute -left-[10%] bottom-[10%] h-[400px] w-[400px] rounded-full bg-blue-500/3"
                    style={{ filter: 'blur(60px)' }}
                />
            </div>
        );
    }

    return (
        <div className="fixed inset-0 -z-10 overflow-hidden pointer-events-none">
            {/* Soft gradient blobs - используем transform вместо layout анимаций */}
            <motion.div
                className="absolute -right-[10%] top-[5%] h-[500px] w-[500px] rounded-full bg-amber-400/5 gpu-accelerated"
                style={{ filter: 'blur(120px)' }}
                animate={{
                    y: [0, 50, -50, 0],
                    scale: [1, 1.1, 0.9, 1],
                }}
                transition={{
                    duration: 20,
                    repeat: Infinity,
                    ease: "easeInOut",
                }}
            />
            <motion.div
                className="absolute -left-[10%] bottom-[10%] h-[600px] w-[600px] rounded-full bg-blue-500/5 gpu-accelerated"
                style={{ filter: 'blur(120px)' }}
                animate={{
                    y: [0, -60, 40, 0],
                    scale: [1, 1.2, 0.95, 1],
                }}
                transition={{
                    duration: 25,
                    repeat: Infinity,
                    ease: "easeInOut",
                }}
            />

            {/* Scissors */}
            <motion.div
                className="absolute left-[10%] top-[20%] text-white/5"
                animate={{
                    y: [0, -20, 0],
                    rotate: [-10, 5, -10],
                }}
                transition={{
                    duration: 15,
                    repeat: Infinity,
                    ease: "easeInOut",
                }}
            >
                <svg width="120" height="120" viewBox="0 0 24 24" fill="currentColor">
                    <path d="M5.335 2.885a.75.75 0 011.04 0l4.75 4.75a.75.75 0 010 1.06l-4.75 4.75a.75.75 0 01-1.06-1.06l3.69-3.69H2.25a.75.75 0 010-1.5h6.755l-3.69-3.69a.75.75 0 010-1.06z" />
                    <path d="M15.364 3.536a6 6 0 00-8.485 8.485l1.768 1.768a.75.75 0 001.06-1.06l-1.768-1.768a4.5 4.5 0 116.364-6.364l6.364 6.364a4.5 4.5 0 11-6.364 6.364l-1.768-1.768a.75.75 0 00-1.06 1.06l1.768 1.768a6 6 0 108.485-8.485l-6.364-6.364z" />
                </svg>
            </motion.div>

            {/* Razor/Comb abstract shape */}
            <motion.div
                className="absolute right-[15%] bottom-[25%] text-white/5"
                animate={{
                    y: [0, 30, 0],
                    rotate: [15, -5, 15],
                }}
                transition={{
                    duration: 18,
                    repeat: Infinity,
                    ease: "easeInOut",
                    delay: 2,
                }}
            >
                <svg width="140" height="140" viewBox="0 0 24 24" fill="currentColor">
                    <path d="M18.375 2.25c-1.035 0-1.875.84-1.875 1.875v15.75c0 1.035.84 1.875 1.875 1.875h.75c1.035 0 1.875-.84 1.875-1.875V4.125c0-1.036-.84-1.875-1.875-1.875h-.75zM9.75 8.625c0-1.036.84-1.875 1.875-1.875h.75c1.036 0 1.875.84 1.875 1.875v11.25c0 1.035-.84 1.875-1.875 1.875h-.75a1.875 1.875 0 01-1.875-1.875V8.625zM3 13.125c0-1.036.84-1.875 1.875-1.875h.75c1.036 0 1.875.84 1.875 1.875v6.75c0 1.035-.84 1.875-1.875 1.875h-.75A1.875 1.875 0 013 19.875v-6.75z" />
                </svg>
            </motion.div>

            {/* Barber Pole Stripe (Abstract) */}
            <motion.div
                className="absolute right-[30%] top-[15%] w-20 h-64 bg-gradient-to-b from-red-500/10 via-white/5 to-blue-500/10 rounded-full blur-2xl"
                animate={{
                    opacity: [0.3, 0.6, 0.3],
                    scaleY: [1, 1.2, 1],
                }}
                transition={{
                    duration: 8,
                    repeat: Infinity,
                    ease: "easeInOut",
                }}
            />
        </div>
    );
};

// Мемоизируем для предотвращения лишних ре-рендеров
export const FloatingBackground = memo(FloatingBackgroundComponent);


import React from 'react';

/**
 * Минималистичные декоративные элементы барбершопа для фона.
 * Лёгкие контурные иконки с очень низкой непрозрачностью.
 */

// Иконка ножниц
const ScissorsDecor = ({ className }: { className?: string }) => (
    <svg className={className} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="0.5" strokeLinecap="round" strokeLinejoin="round">
        <circle cx="6" cy="6" r="3" />
        <circle cx="6" cy="18" r="3" />
        <line x1="20" y1="4" x2="8.12" y2="15.88" />
        <line x1="14.47" y1="14.48" x2="20" y2="20" />
        <line x1="8.12" y1="8.12" x2="12" y2="12" />
    </svg>
);

// Иконка расчёски
const CombDecor = ({ className }: { className?: string }) => (
    <svg className={className} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="0.5" strokeLinecap="round" strokeLinejoin="round">
        <rect x="4" y="2" width="16" height="6" rx="1" />
        <line x1="6" y1="8" x2="6" y2="22" />
        <line x1="9" y1="8" x2="9" y2="22" />
        <line x1="12" y1="8" x2="12" y2="22" />
        <line x1="15" y1="8" x2="15" y2="22" />
        <line x1="18" y1="8" x2="18" y2="22" />
    </svg>
);

// Иконка бритвы (опасная бритва)
const RazorDecor = ({ className }: { className?: string }) => (
    <svg className={className} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="0.5" strokeLinecap="round" strokeLinejoin="round">
        <path d="M6 3h12l-1 7H7L6 3z" />
        <rect x="7" y="10" width="10" height="4" rx="1" />
        <path d="M9 14v7M15 14v7" />
    </svg>
);

// Иконка фена
const DryerDecor = ({ className }: { className?: string }) => (
    <svg className={className} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="0.5" strokeLinecap="round" strokeLinejoin="round">
        <ellipse cx="8" cy="12" rx="6" ry="5" />
        <path d="M14 12h8" />
        <path d="M18 9l3 3-3 3" />
        <circle cx="8" cy="12" r="2" />
    </svg>
);

export const BarbershopElements: React.FC = () => {
    return (
        <div className="fixed inset-0 pointer-events-none overflow-hidden z-0">
            {/* Ножницы - левый верхний угол */}
            <div 
                className="absolute top-16 -left-8 w-28 h-28 text-slate-500 barber-icon-float-1"
                style={{ opacity: 0.025 }}
            >
                <ScissorsDecor className="w-full h-full" />
            </div>

            {/* Расчёска - правый верхний угол */}
            <div 
                className="absolute top-32 -right-6 w-20 h-20 text-slate-500 barber-icon-float-2"
                style={{ opacity: 0.02 }}
            >
                <CombDecor className="w-full h-full" />
            </div>

            {/* Бритва - левый нижний угол */}
            <div 
                className="absolute bottom-40 -left-6 w-24 h-24 text-slate-500 barber-icon-float-3"
                style={{ opacity: 0.02 }}
            >
                <RazorDecor className="w-full h-full" />
            </div>

            {/* Фен - правый нижний угол */}
            <div 
                className="absolute bottom-64 -right-8 w-24 h-24 text-slate-500 barber-icon-float-4"
                style={{ opacity: 0.015 }}
            >
                <DryerDecor className="w-full h-full" />
            </div>

            {/* Дополнительные ножницы - центр справа */}
            <div 
                className="absolute top-1/2 -right-10 w-16 h-16 text-slate-500 barber-icon-float-1"
                style={{ 
                    opacity: 0.015,
                    transform: 'rotate(45deg)',
                    animationDirection: 'reverse'
                }}
            >
                <ScissorsDecor className="w-full h-full" />
            </div>

            {/* Маленькая расчёска - левый центр */}
            <div 
                className="absolute top-1/3 -left-4 w-12 h-12 text-slate-500 barber-icon-float-2"
                style={{ 
                    opacity: 0.015,
                    animationDelay: '-5s'
                }}
            >
                <CombDecor className="w-full h-full" />
            </div>
        </div>
    );
};


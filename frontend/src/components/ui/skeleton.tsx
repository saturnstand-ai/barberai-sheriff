import React from 'react';

interface SkeletonProps {
  className?: string;
  variant?: 'text' | 'circular' | 'rectangular';
  width?: string | number;
  height?: string | number;
}

/**
 * Skeleton loading компонент для плавной загрузки контента
 */
export const Skeleton: React.FC<SkeletonProps> = ({
  className = '',
  variant = 'rectangular',
  width,
  height,
}) => {
  const baseClasses = 'animate-pulse bg-white/5';
  
  const variantClasses = {
    text: 'rounded',
    circular: 'rounded-full',
    rectangular: 'rounded-xl',
  };

  return (
    <div
      className={`${baseClasses} ${variantClasses[variant]} ${className}`}
      style={{
        width: width,
        height: height,
      }}
    />
  );
};

/**
 * Skeleton для карточки стиля
 */
export const StyleCardSkeleton: React.FC = () => (
  <div className="rounded-2xl border border-sheriff-border bg-sheriff-bg-elevated overflow-hidden">
    <Skeleton className="w-full h-48" />
    <div className="p-4 space-y-2">
      <Skeleton className="h-5 w-3/4" />
      <Skeleton className="h-3 w-full" />
      <Skeleton className="h-3 w-2/3" />
    </div>
  </div>
);

/**
 * Skeleton для экрана загрузки приложения
 */
export const AppLoadingSkeleton: React.FC = () => (
  <div className="min-h-screen bg-sheriff-bg p-4 space-y-6">
    {/* Header skeleton */}
    <div className="flex items-center justify-between">
      <Skeleton className="h-8 w-32" />
      <Skeleton variant="circular" width={40} height={40} />
    </div>
    
    {/* Main content skeleton */}
    <div className="space-y-4">
      <Skeleton className="h-6 w-48" />
      <div className="grid grid-cols-2 gap-4">
        <StyleCardSkeleton />
        <StyleCardSkeleton />
        <StyleCardSkeleton />
        <StyleCardSkeleton />
      </div>
    </div>
    
    {/* Bottom nav skeleton */}
    <div className="fixed bottom-0 left-0 right-0 p-4 bg-sheriff-bg border-t border-sheriff-border">
      <div className="flex justify-around">
        <Skeleton variant="circular" width={48} height={48} />
        <Skeleton variant="circular" width={48} height={48} />
        <Skeleton variant="circular" width={48} height={48} />
        <Skeleton variant="circular" width={48} height={48} />
      </div>
    </div>
  </div>
);


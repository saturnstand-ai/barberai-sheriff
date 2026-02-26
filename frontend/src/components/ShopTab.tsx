import React, { useState, useMemo, useEffect, useCallback, memo } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { X, Info } from 'lucide-react';
import { GlowCard } from './ui/glow-card';
import { shopProducts, type ShopProduct, type ShopCategory } from '../data/shopProducts';
import { useShouldAnimate, useLiteModeContext } from '../hooks/useLiteMode';
import { measureTTI, warnLargeBatch, checkImageOptimization } from '../utils/perfDebug';
import { PremiumButton } from './ui/PremiumButton';

// Batch size for progressive rendering
const INITIAL_BATCH_SIZE = 6;
const BATCH_INCREMENT = 4;

type CategoryFilter = ShopCategory | "all";

// Memoized product card component
const ProductCard = memo(({ 
  product, 
  index, 
  onInfo,
  shouldAnimate 
}: { 
  product: ShopProduct; 
  index: number; 
  onInfo: (p: ShopProduct) => void;
  shouldAnimate: boolean;
}) => {
  const getVolumesText = (p: ShopProduct): string => {
    const volumes = p.variants
      .filter(v => v.volume !== null)
      .map(v => v.volume)
      .join(' / ');
    return volumes || '';
  };

  return (
    <motion.div
      initial={shouldAnimate ? { opacity: 0, y: 20 } : { opacity: 1 }}
      animate={{ opacity: 1, y: 0 }}
      whileHover={{ y: -2 }}
      transition={shouldAnimate ? { delay: Math.min(index * 0.03, 0.2), duration: 0.2 } : { duration: 0.1 }}
      className="allow-pan-y"
    >
      <GlowCard 
        glowColor="gold" 
        customSize 
        className="h-full flex flex-col allow-pan-y"
      >
        <div className="flex flex-col h-full" style={{ minHeight: '420px' }}>
          {/* Product Image - optimized with fixed dimensions */}
          <div 
            className="relative w-full mb-3 rounded-xl overflow-hidden"
            style={{ 
              aspectRatio: '1/1',
              background: 'linear-gradient(145deg, rgba(14,14,14,0.98) 0%, rgba(20,20,20,0.95) 100%)',
              border: '1px solid rgba(255, 255, 255, 0.06)',
              boxShadow: 'inset 0 1px 0 rgba(255,255,255,0.04), 0 2px 8px rgba(0,0,0,0.35)'
            }}
          >
            <img
              src={product.image}
              alt={product.name}
              width={400}
              height={300}
              loading="lazy"
              decoding="async"
              className="w-full h-full object-cover"
              onError={(e) => {
                const target = e.target as HTMLImageElement;
                target.src = 'data:image/svg+xml,%3Csvg xmlns="http://www.w3.org/2000/svg" width="400" height="300"%3E%3Crect fill="%2315151a" width="400" height="300"/%3E%3Ctext x="50%25" y="50%25" dominant-baseline="middle" text-anchor="middle" fill="%23d4af37" font-size="24" font-family="Arial"%3EWHITE%3C/text%3E%3C/svg%3E';
              }}
            />
            {product.isNew && (
              <div 
                className="absolute top-2 right-2 px-2 py-0.5 text-black text-[10px] font-bold rounded-full"
                style={{
                  background: 'linear-gradient(145deg, #D4AF37 0%, #B8962F 100%)',
                  boxShadow: '0 2px 6px rgba(0,0,0,0.35)'
                }}
              >
                NEW
              </div>
            )}
          </div>

          {/* Product Info */}
          <div className="flex-1 flex flex-col">
            <div className="mb-2">
              <h3 className="font-medium text-white text-base mb-1 tracking-tight leading-snug">{product.name}</h3>
              <p className="text-white/60 text-xs mb-1.5 leading-relaxed">{product.subtitle}</p>
              <p className="text-white/45 text-[11px] leading-relaxed line-clamp-2">
                {product.description}
              </p>
            </div>

            {/* Price */}
            <div className="mb-2">
              <span className="text-white font-semibold text-base">
                от {product.priceFrom} ₽
              </span>
              {getVolumesText(product) && (
                <p className="text-white/50 text-[10px] mt-0.5">
                  {getVolumesText(product)}
                </p>
              )}
            </div>

            {/* Tags */}
            <div className="flex flex-wrap gap-1.5 mb-3">
              {product.tags.slice(0, 2).map((tag) => (
                <span
                  key={tag}
                  className="px-2 py-0.5 text-[10px] rounded-full"
                  style={{
                    background: 'rgba(255,255,255,0.04)',
                    color: 'rgba(255,255,255,0.5)',
                    border: '1px solid rgba(255,255,255,0.06)'
                  }}
                >
                  {tag}
                </span>
              ))}
            </div>

            {/* Action Button */}
            <PremiumButton
              onClick={() => onInfo(product)}
              variant="secondary"
              className="w-full text-xs py-2 h-auto rounded-xl"
            >
              <Info size={14} />
              Подробнее
            </PremiumButton>
          </div>
        </div>
      </GlowCard>
    </motion.div>
  );
});

ProductCard.displayName = 'ProductCard';

export const ShopTab: React.FC = () => {
  const [selectedCategory, setSelectedCategory] = useState<CategoryFilter>("all");
  const [selectedProduct, setSelectedProduct] = useState<ShopProduct | null>(null);
  const [visibleCount, setVisibleCount] = useState(INITIAL_BATCH_SIZE);
  const shouldAnimate = useShouldAnimate();
  const { isLiteMode } = useLiteModeContext();

  const categories: { value: CategoryFilter; label: string }[] = [
    { value: "all", label: "Все" },
    { value: "styling", label: "Стайлинг" },
    { value: "haircare", label: "Волосы" },
    { value: "beard", label: "Борода и после бритья" },
  ];

  const filteredProducts = useMemo(() => {
    let products: ShopProduct[];
    if (selectedCategory === "all") {
      products = shopProducts;
    } else if (selectedCategory === "beard") {
      products = shopProducts.filter((p) => p.category === "beard" || p.category === "aftershave");
    } else {
      products = shopProducts.filter((p) => p.category === selectedCategory);
    }
    // Warn about large batches in perf mode
    warnLargeBatch('ShopTab', products.length, 10);
    return products;
  }, [selectedCategory]);

  // Visible products for batch rendering
  const visibleProducts = useMemo(() => {
    return filteredProducts.slice(0, visibleCount);
  }, [filteredProducts, visibleCount]);

  const hasMore = visibleCount < filteredProducts.length;

  // Reset visible count when category changes
  useEffect(() => {
    setVisibleCount(INITIAL_BATCH_SIZE);
  }, [selectedCategory]);

  // Measure TTI on mount
  useEffect(() => {
    measureTTI('ShopTab');
    // Check image optimization after render
    const timer = setTimeout(() => {
      checkImageOptimization('.shop-products-grid');
    }, 1000);
    return () => clearTimeout(timer);
  }, []);

  // Load more products on scroll/idle
  useEffect(() => {
    if (!hasMore) return;

    const loadMore = () => {
      setVisibleCount(prev => Math.min(prev + BATCH_INCREMENT, filteredProducts.length));
    };

    // Use requestIdleCallback for progressive loading
    if ('requestIdleCallback' in window) {
      const id = (window as any).requestIdleCallback(loadMore, { timeout: 2000 });
      return () => (window as any).cancelIdleCallback(id);
    } else {
      const timer = setTimeout(loadMore, 500);
      return () => clearTimeout(timer);
    }
  }, [visibleCount, hasMore, filteredProducts.length]);

  const handleProductInfo = useCallback((product: ShopProduct) => {
    setSelectedProduct(product);
  }, []);

  const closeProductModal = useCallback(() => {
    setSelectedProduct(null);
  }, []);

  return (
    <motion.div 
      initial={{ opacity: 0, y: 20 }} 
      animate={{ opacity: 1, y: 0 }} 
      className="space-y-6 pb-24"
      style={{ touchAction: 'pan-y' }}
    >
      {/* Header */}
      <div>
        <h2 className="text-2xl font-medium text-white tracking-tight">Каталог WHITE</h2>
        <p className="text-sheriff-text-secondary text-sm">Премиальная косметика для барберов</p>
      </div>

      {/* Category Filter - Apple Segmented Control (White/Gray) */}
      <div 
        className="relative p-1 rounded-2xl overflow-x-auto scrollbar-hide"
        style={{
          background: 'rgba(255,255,255,0.06)',
          border: '1px solid rgba(255,255,255,0.08)',
          boxShadow: 'inset 0 1px 0 rgba(255,255,255,0.03), 0 2px 6px rgba(0,0,0,0.25)'
        }}
      >
        <div className="flex gap-1 relative">
          {categories.map((cat) => {
            const isActive = selectedCategory === cat.value;
            return (
              <motion.button
                key={cat.value}
                whileTap={{ scale: 0.97 }}
                onClick={() => setSelectedCategory(cat.value)}
                className="relative px-4 py-2 rounded-xl text-sm font-medium whitespace-nowrap z-10"
                style={{
                  color: isActive ? 'rgba(0,0,0,0.95)' : 'rgba(255,255,255,0.6)',
                  transition: 'color 200ms cubic-bezier(0.25, 0.1, 0.25, 1)'
                }}
              >
                {isActive && (
                  <motion.div
                    layoutId="activeCategory"
                    className="absolute inset-0 rounded-xl"
                    style={{
                      background: 'linear-gradient(145deg, rgba(255,255,255,0.95) 0%, rgba(240,240,242,0.92) 100%)',
                      boxShadow: '0 1px 3px rgba(0,0,0,0.2), 0 0.5px 1px rgba(0,0,0,0.15), inset 0 0.5px 0 rgba(255,255,255,0.8)'
                    }}
                    transition={{
                      type: "spring",
                      stiffness: 380,
                      damping: 28
                    }}
                  />
                )}
                <span className="relative z-10">{cat.label}</span>
              </motion.button>
            );
          })}
        </div>
      </div>

      {/* Products Grid - 2 columns on all screens */}
      <div className="shop-products-grid grid grid-cols-2 gap-3 sm:gap-4">
        {visibleProducts.map((product, index) => (
          <ProductCard
            key={product.id}
            product={product}
            index={index}
            onInfo={handleProductInfo}
            shouldAnimate={shouldAnimate}
          />
        ))}
      </div>

      {/* Load more indicator */}
      {hasMore && (
        <div className="flex justify-center py-4">
          <div className="w-6 h-6 border-2 border-sheriff-accent/30 border-t-sheriff-accent rounded-full animate-spin" />
        </div>
      )}

      {filteredProducts.length === 0 && (
        <motion.div
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          className="text-center py-12"
        >
          <p className="text-sheriff-text-secondary">Товары в этой категории отсутствуют</p>
        </motion.div>
      )}

      {/* Product Details Modal */}
      <AnimatePresence>
        {selectedProduct && (
          <>
            <motion.div 
              initial={{ opacity: 0 }} 
              animate={{ opacity: 1 }} 
              exit={{ opacity: 0 }} 
              onClick={closeProductModal} 
              className={`fixed inset-0 bg-black/80 z-40 ${isLiteMode ? '' : 'backdrop-blur-sm'}`}
            />
            <div className="fixed inset-0 z-50 flex items-end sm:items-center justify-center p-4 pointer-events-none">
              <motion.div
                initial={{ opacity: 0, y: 100, scale: 0.95 }}
                animate={{ opacity: 1, y: 0, scale: 1 }}
                exit={{ opacity: 0, y: 100, scale: 0.95 }}
                transition={{ type: "spring", damping: 25, stiffness: 300 }}
                className="bg-sheriff-bg-elevated w-full max-w-md max-h-[90vh] overflow-y-auto rounded-3xl pointer-events-auto border border-sheriff-border shadow-2xl"
                onClick={(e) => e.stopPropagation()}
              >
                <div className="p-6 pb-28">
                  {/* Modal Header */}
                  <div className="flex items-center justify-between mb-6">
                    <h3 className="text-xl font-bold text-white">Детали продукта</h3>
                    <motion.button 
                      whileHover={{ scale: 1.05 }}
                      whileTap={{ scale: 0.96, rotate: 90 }}
                      transition={{ duration: 0.24, ease: [0.22, 1, 0.36, 1] }}
                      onClick={closeProductModal} 
                      className="p-2 rounded-full text-sheriff-muted hover:text-white"
                      style={{
                        background: 'linear-gradient(145deg, #0b0b0d 0%, #070708 100%)',
                        border: '1px solid rgba(255,255,255,0.06)',
                        boxShadow: 'inset 0 1px 0 rgba(255,255,255,0.04), 0 2px 8px rgba(0,0,0,0.35)'
                      }}
                    >
                      <X size={20} />
                    </motion.button>
                  </div>

                  {/* Product Image */}
                  <div 
                    className="relative w-full h-64 mb-6 rounded-xl overflow-hidden"
                    style={{
                      background: 'linear-gradient(145deg, #0a0a0c 0%, #060607 100%)',
                      border: '1px solid rgba(255, 255, 255, 0.06)',
                      boxShadow: 'inset 0 1px 0 rgba(255,255,255,0.04), 0 3px 10px rgba(0,0,0,0.35)'
                    }}
                  >
                    <img
                      src={selectedProduct.image}
                      alt={selectedProduct.name}
                      className="w-full h-full object-cover"
                      onError={(e) => {
                        const target = e.target as HTMLImageElement;
                        target.src = 'data:image/svg+xml,%3Csvg xmlns="http://www.w3.org/2000/svg" width="400" height="300"%3E%3Crect fill="%2315151a" width="400" height="300"/%3E%3Ctext x="50%25" y="50%25" dominant-baseline="middle" text-anchor="middle" fill="%23d4af37" font-size="24" font-family="Arial"%3EWHITE%3C/text%3E%3C/svg%3E';
                      }}
                    />
                  </div>

                  {/* Product Name & Subtitle */}
                  <div className="mb-4">
                    <h2 className="text-2xl font-medium text-white mb-2 tracking-tight">{selectedProduct.name}</h2>
                    {selectedProduct.subtitle && (
                      <p className="text-white/65 text-sm">{selectedProduct.subtitle}</p>
                    )}
                  </div>

                  {/* Full Description */}
                  <div className="mb-6">
                    <p className="text-sheriff-text-secondary text-sm leading-relaxed whitespace-pre-line">
                      {selectedProduct.description}
                    </p>
                  </div>

                  {/* Variants / Sizes & Prices */}
                  <div className="mb-6">
                    <h4 className="text-white font-semibold mb-3">Размеры и цены</h4>
                    <div className="space-y-2">
                      {selectedProduct.variants.map((variant, idx) => (
                        <div
                          key={idx}
                          className="flex items-center justify-between p-3 rounded-xl"
                          style={{
                            background: 'linear-gradient(145deg, #0a0a0c 0%, #070708 100%)',
                            border: '1px solid rgba(255,255,255,0.06)',
                            boxShadow: 'inset 0 1px 0 rgba(255,255,255,0.04), 0 2px 6px rgba(0,0,0,0.35)'
                          }}
                        >
                          {variant.volume ? (
                            <>
                              <span className="text-white/50 text-sm">
                                {variant.volume}
                              </span>
                              <span className="text-white font-semibold">
                                {variant.price} ₽
                              </span>
                            </>
                          ) : (
                            <span className="text-white font-semibold ml-auto">
                              {variant.price} ₽
                            </span>
                          )}
                        </div>
                      ))}
                    </div>
                  </div>

                  {/* Tags */}
                  {selectedProduct.tags.length > 0 && (
                    <div className="mb-6">
                      <div className="flex flex-wrap gap-2">
                        {selectedProduct.tags.map((tag) => (
                          <span
                            key={tag}
                            className="px-3 py-1 text-xs rounded-full"
                            style={{
                              background: 'linear-gradient(145deg, #0a0a0c 0%, #070708 100%)',
                              color: 'rgba(255,255,255,0.55)',
                              border: '1px solid rgba(255,255,255,0.05)',
                              boxShadow: 'inset 0 1px 0 rgba(255,255,255,0.03), 0 1px 3px rgba(0,0,0,0.3)'
                            }}
                          >
                            {tag}
                          </span>
                        ))}
                      </div>
                    </div>
                  )}

                  {/* CTA Button */}
                  <PremiumButton
                    onClick={closeProductModal}
                    variant="primary"
                    fullWidth
                    className="rounded-xl h-12 text-sm"
                  >
                    В наличии в барбершопе
                  </PremiumButton>
                </div>
              </motion.div>
            </div>
          </>
        )}
      </AnimatePresence>
    </motion.div>
  );
};


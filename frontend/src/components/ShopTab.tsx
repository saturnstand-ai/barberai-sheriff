import React, { useState, useMemo, useEffect, useCallback, memo } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { X, Info } from 'lucide-react';
import { GlowCard } from './ui/glow-card';
import { shopProducts, type ShopProduct, type ShopCategory } from '../data/shopProducts';
import { useShouldAnimate, useLiteModeContext } from '../hooks/useLiteMode';
import { measureTTI, warnLargeBatch, checkImageOptimization } from '../utils/perfDebug';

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
      transition={shouldAnimate ? { delay: Math.min(index * 0.03, 0.2) } : { duration: 0.1 }}
      className="allow-pan-y"
    >
      <GlowCard 
        glowColor="gold" 
        customSize 
        className="h-full flex flex-col allow-pan-y"
      >
        <div className="flex flex-col h-full">
          {/* Product Image - optimized with fixed dimensions */}
          <div 
            className="relative w-full mb-4 rounded-xl overflow-hidden bg-sheriff-bg border border-sheriff-border/30"
            style={{ aspectRatio: '4/3' }}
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
              <div className="absolute top-3 right-3 px-2 py-1 bg-sheriff-accent text-black text-xs font-bold rounded-full">
                NEW
              </div>
            )}
          </div>

          {/* Product Info */}
          <div className="flex-1 flex flex-col">
            <div className="mb-3">
              <h3 className="font-bold text-white text-lg mb-1">{product.name}</h3>
              <p className="text-sheriff-accent text-sm mb-2">{product.subtitle}</p>
              <p className="text-sheriff-text-secondary text-xs leading-relaxed mb-3 line-clamp-2">
                {product.description}
              </p>
            </div>

            {/* Price */}
            <div className="mb-2">
              <span className="text-sheriff-accent font-bold text-lg">
                от {product.priceFrom} ₽
              </span>
              {getVolumesText(product) && (
                <p className="text-sheriff-text-secondary text-xs mt-1">
                  {getVolumesText(product)}
                </p>
              )}
            </div>

            {/* Tags */}
            <div className="flex flex-wrap gap-2 mb-4">
              {product.tags.map((tag) => (
                <span
                  key={tag}
                  className="px-2 py-1 text-xs bg-sheriff-bg-elevated text-sheriff-text-secondary rounded-full border border-sheriff-border/30"
                >
                  {tag}
                </span>
              ))}
            </div>

            {/* Action Button */}
            <button
              onClick={() => onInfo(product)}
              className="w-full py-2.5 px-4 bg-sheriff-accent/10 hover:bg-sheriff-accent/20 text-sheriff-accent rounded-xl transition-all duration-200 border border-sheriff-accent/30 flex items-center justify-center gap-2 text-sm font-medium"
            >
              <Info size={16} />
              В наличии в барбершопе
            </button>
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
        <h2 className="text-2xl font-bold text-white">🛍️ Каталог WHITE</h2>
        <p className="text-sheriff-text-secondary text-sm">Премиальная косметика для барберов</p>
      </div>

      {/* Category Filter */}
      <div className="flex gap-2 overflow-x-auto pb-2 scrollbar-hide">
        {categories.map((cat) => (
          <motion.button
            key={cat.value}
            whileHover={{ scale: 1.05 }}
            whileTap={{ scale: 0.95 }}
            onClick={() => setSelectedCategory(cat.value)}
            className={`
              px-4 py-2 rounded-full text-sm font-medium whitespace-nowrap transition-all duration-200
              ${selectedCategory === cat.value
                ? 'bg-sheriff-accent text-black shadow-lg shadow-sheriff-accent/30'
                : 'bg-sheriff-bg-elevated text-sheriff-text-secondary border border-sheriff-border hover:bg-white/5'
              }
            `}
          >
            {cat.label}
          </motion.button>
        ))}
      </div>

      {/* Products Grid */}
      <div className="shop-products-grid grid grid-cols-1 md:grid-cols-2 gap-6">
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
                      whileHover={{ scale: 1.1, rotate: 90 }}
                      whileTap={{ scale: 0.9 }}
                      onClick={closeProductModal} 
                      className="p-2 hover:bg-white/10 rounded-full transition-colors text-sheriff-muted hover:text-white"
                    >
                      <X size={20} />
                    </motion.button>
                  </div>

                  {/* Product Image */}
                  <div className="relative w-full h-64 mb-6 rounded-xl overflow-hidden bg-sheriff-bg border border-sheriff-border/30">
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
                    <h2 className="text-2xl font-bold text-white mb-2">{selectedProduct.name}</h2>
                    {selectedProduct.subtitle && (
                      <p className="text-sheriff-accent text-sm">{selectedProduct.subtitle}</p>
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
                          className="flex items-center justify-between p-3 bg-sheriff-bg rounded-xl border border-sheriff-border"
                        >
                          {variant.volume ? (
                            <>
                              <span className="text-sheriff-text-secondary text-sm">
                                {variant.volume}
                              </span>
                              <span className="text-sheriff-accent font-bold">
                                {variant.price} ₽
                              </span>
                            </>
                          ) : (
                            <span className="text-sheriff-accent font-bold ml-auto">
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
                            className="px-3 py-1 text-xs bg-sheriff-bg-elevated text-sheriff-text-secondary rounded-full border border-sheriff-border/30"
                          >
                            {tag}
                          </span>
                        ))}
                      </div>
                    </div>
                  )}

                  {/* CTA Button */}
                  <button
                    onClick={closeProductModal}
                    className="w-full py-3 px-4 bg-sheriff-accent/10 hover:bg-sheriff-accent/20 text-sheriff-accent rounded-xl transition-all duration-200 border border-sheriff-accent/30 flex items-center justify-center gap-2 text-sm font-medium"
                  >
                    В наличии в барбершопе
                  </button>
                </div>
              </motion.div>
            </div>
          </>
        )}
      </AnimatePresence>
    </motion.div>
  );
};

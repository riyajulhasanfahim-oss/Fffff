import React, { useState, useMemo, useEffect, useRef, memo } from 'react';
import { ChevronDown, Check } from 'lucide-react';
import ProductCard, { Product } from '../ui/ProductCard';
import { isDemoOrSampleProduct } from '../../services/productService';

interface AllProductsFeedProps {
  products: Product[];
}

const INITIAL_VISIBLE_COUNT = 60;
const LOAD_MORE_STEP = 60;

const AllProductsFeed = memo(function AllProductsFeed({ products }: AllProductsFeedProps) {
  // Pre-rendered batching so products are already visible before scrolling down
  const [visibleCount, setVisibleCount] = useState<number>(INITIAL_VISIBLE_COUNT);
  const loadMoreRef = useRef<HTMLDivElement>(null);

  // Keep real vendor products strictly ahead of demo products
  const sortedProducts = useMemo(() => {
    return [...products].sort((a, b) => {
      const isDemoA = isDemoOrSampleProduct(a);
      const isDemoB = isDemoOrSampleProduct(b);
      if (!isDemoA && isDemoB) return -1;
      if (isDemoA && !isDemoB) return 1;
      return 0;
    });
  }, [products]);

  // Synchronous batch reveal without artificial setTimeout delay
  const handleLoadMore = () => {
    setVisibleCount(prev => Math.min(prev + LOAD_MORE_STEP, sortedProducts.length));
  };

  // Pre-render next batch well ahead (1200px) of user scroll position
  useEffect(() => {
    const observer = new IntersectionObserver((entries) => {
      const first = entries[0];
      if (first.isIntersecting && visibleCount < sortedProducts.length) {
        setVisibleCount(prev => Math.min(prev + LOAD_MORE_STEP, sortedProducts.length));
      }
    }, { threshold: 0, rootMargin: '1200px' });

    const currentRef = loadMoreRef.current;
    if (currentRef) {
      observer.observe(currentRef);
    }

    return () => {
      if (currentRef) observer.unobserve(currentRef);
    };
  }, [visibleCount, sortedProducts.length]);

  const displayedProducts = useMemo(() => {
    return sortedProducts.slice(0, visibleCount);
  }, [sortedProducts, visibleCount]);

  const hasMore = visibleCount < sortedProducts.length;

  if (!products || products.length === 0) return null;

  return (
    <section className="py-3 sm:py-5 lg:py-6 bg-slate-50">
      <div className="max-w-7xl mx-auto px-2.5 sm:px-6 lg:px-8">

        {/* Product Grid */}
        <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 xl:grid-cols-4 gap-2.5 sm:gap-4 lg:gap-5">
          {displayedProducts.map((product) => (
            <div key={product.id}>
              <ProductCard product={product} />
            </div>
          ))}
        </div>

        {/* Load More & Infinite Scroll Trigger Element */}
        <div ref={loadMoreRef} className="mt-6 sm:mt-8 flex flex-col items-center justify-center gap-2">
          {hasMore ? (
            <button
              type="button"
              onClick={handleLoadMore}
              className="inline-flex items-center justify-center gap-2 px-6 sm:px-8 py-3 bg-white hover:bg-slate-50 text-slate-800 font-bold text-xs sm:text-sm rounded-full border border-slate-300 shadow-xs hover:shadow-md transition-all active:scale-95 cursor-pointer"
            >
              <span>আরও পণ্য দেখুন</span>
              <ChevronDown className="w-4 h-4 text-slate-500" />
            </button>
          ) : (
            displayedProducts.length > 0 && (
              <div className="text-center py-3 text-xs font-semibold text-slate-400 bg-white/70 px-4 py-2 rounded-full border border-slate-200/60 inline-flex items-center gap-1.5">
                <Check className="w-3.5 h-3.5 text-emerald-500 stroke-[3]" />
                <span>সকল ভেন্ডরের সব পণ্য দেখানো হয়েছে</span>
              </div>
            )
          )}
        </div>

      </div>
    </section>
  );
});

export default AllProductsFeed;

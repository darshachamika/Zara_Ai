'use client';
import { motion } from 'framer-motion';

interface Product {
  id?: string;
  name: string;
  price: number;
  image?: string;
  rating?: number;
  delivery?: string;
  category?: string;
  url?: string;
}

interface Props {
  product: Product;
  onAddToCart?: (product: Product) => void;
}

export default function ProductCard({ product, onAddToCart }: Props) {
  return (
    <motion.div
      className="w-full rounded-2xl border border-white/[0.08] overflow-hidden shadow-md flex flex-col bg-white/[0.06] backdrop-blur-md hover:bg-white/[0.1] transition-colors"
      whileHover={{ y: -4, scale: 1.02 }}
      whileTap={{ scale: 0.98 }}
      transition={{ type: 'spring', stiffness: 300, damping: 22 }}
    >
      {/* Top: Image */}
      <div className="relative aspect-[4/3] w-[calc(100%-24px)] overflow-hidden bg-white/5 flex items-center justify-center m-3 rounded-xl border border-white/[0.06] flex-shrink-0">
        {product.image ? (
          <img
            src={product.image}
            alt={product.name}
            className="w-full h-full object-cover"
            onError={e => { (e.target as HTMLImageElement).style.display = 'none'; }}
          />
        ) : (
          <div className="w-full h-full flex items-center justify-center bg-gradient-to-br from-yellow-400/10 to-purple-500/10">
            <svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="#FFD700" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round">
              <path d="M6 2L3 6v14a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2V6l-3-4z"/>
              <line x1="3" y1="6" x2="21" y2="6"/>
              <path d="M16 10a4 4 0 0 1-8 0"/>
            </svg>
          </div>
        )}
        {product.category && (
          <div className="absolute bottom-1.5 left-1.5 px-2 py-0.5 rounded-full text-[9px] font-semibold bg-purple-900/80 text-yellow-300 border border-yellow-400/20 backdrop-blur-sm">
            {product.category}
          </div>
        )}
      </div>

      {/* Bottom: Info */}
      <div className="flex flex-col gap-1.5 p-3 flex-1 min-w-0 justify-between">
        <div>
          <p className="text-[13px] font-bold text-white leading-snug line-clamp-2 h-[38px]">{product.name}</p>

          {/* Rating & Delivery */}
          <div className="flex items-center gap-2 mt-1 flex-wrap">
            {product.rating != null && (
              <div className="flex items-center gap-0.5">
                {[...Array(5)].map((_, i) => (
                  <svg key={i} width="9" height="9" viewBox="0 0 24 24"
                    fill={i < Math.round(product.rating!) ? '#FFD700' : 'none'}
                    stroke={i < Math.round(product.rating!) ? '#FFD700' : 'rgba(255,255,255,0.2)'}
                    strokeWidth="2.5"
                  >
                    <path d="M12 2L14.09 8.26L21 9.27L16 14.14L17.18 21.02L12 17.77L6.82 21.02L8 14.14L3 9.27L9.91 8.26L12 2Z"/>
                  </svg>
                ))}
                <span className="text-[9px] font-medium text-white/50 ml-1">{product.rating}</span>
              </div>
            )}

            {product.delivery && (
              <div className="flex items-center gap-1 text-[9px] text-white/50 max-w-full">
                <svg width="9" height="9" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" className="flex-shrink-0">
                  <rect x="1" y="3" width="15" height="13"/>
                  <polygon points="16 8 20 8 23 11 23 16 16 16 16 8"/>
                  <circle cx="5.5" cy="18.5" r="2.5"/>
                  <circle cx="18.5" cy="18.5" r="2.5"/>
                </svg>
                <span className="truncate">{product.delivery}</span>
              </div>
            )}
          </div>
        </div>

        {/* Pricing & Actions */}
        <div className="flex flex-col gap-2 pt-2 border-t border-white/[0.04] mt-1">
          <div className="flex items-baseline gap-0.5 justify-between">
            <div className="flex items-baseline gap-0.5">
              <span className="text-[10px] font-bold text-yellow-400">Rs.</span>
              <span className="text-[15px] font-extrabold text-yellow-400 font-[family-name:var(--font-nunito)]">{product.price?.toLocaleString()}</span>
            </div>
            {product.url && (
              <a
                href={product.url}
                target="_blank"
                rel="noopener noreferrer"
                className="flex items-center justify-center w-6 h-6 rounded-lg border border-white/10 bg-white/5 text-white/60 hover:text-yellow-400 hover:border-yellow-400/30 hover:bg-white/10 transition-all no-underline"
              >
                <svg width="10" height="10" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                  <path d="M18 13v6a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2h6"/>
                  <polyline points="15 3 21 3 21 9"/>
                  <line x1="10" y1="14" x2="21" y2="3"/>
                </svg>
              </a>
            )}
          </div>

          <button
            onClick={() => onAddToCart?.(product)}
            className="flex items-center justify-center gap-1 py-1.5 px-3 rounded-xl text-[#3B0764] text-[11px] font-black transition-all hover:-translate-y-0.5 active:scale-97 cursor-pointer w-full"
            style={{
              background: 'linear-gradient(135deg, #FFD700 0%, #F59E0B 100%)',
              boxShadow: '0 4px 10px rgba(123,47,255,0.30)',
            }}
          >
            <svg width="10" height="10" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round">
              <line x1="12" y1="5" x2="12" y2="19"/><line x1="5" y1="12" x2="19" y2="12"/>
            </svg>
            Add to Cart
          </button>
        </div>
      </div>
    </motion.div>
  );
}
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
      className="w-[165px] flex-shrink-0 rounded-2xl bg-white border border-black/[0.06] overflow-hidden shadow-sm flex flex-col"
      whileHover={{ scale: 1.02, y: -4 }}
      whileTap={{ scale: 0.98 }}
      transition={{ type: 'spring', stiffness: 300, damping: 20 }}
    >
      {/* Image */}
      <div className="relative w-full h-[105px] overflow-hidden bg-[#FFF9F2]">
        {product.image ? (
          <img
            src={product.image}
            alt={product.name}
            className="w-full h-full object-cover"
            onError={e => { (e.target as HTMLImageElement).style.display = 'none'; }}
          />
        ) : (
          <div className="w-full h-full flex items-center justify-center bg-gradient-to-br from-[#FFC700]/10 to-[#E8772E]/5">
            <svg width="28" height="28" viewBox="0 0 24 24" fill="none" stroke="#FFC700" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round">
              <path d="M6 2L3 6v14a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2V6l-3-4z"/>
              <line x1="3" y1="6" x2="21" y2="6"/>
              <path d="M16 10a4 4 0 0 1-8 0"/>
            </svg>
          </div>
        )}
        {product.category && (
          <div className="absolute bottom-1.5 left-1.5 px-2 py-0.5 rounded-full text-[9px] font-semibold bg-white/88 text-[#666] backdrop-blur-sm">
            {product.category}
          </div>
        )}
      </div>

      {/* Info */}
      <div className="flex flex-col gap-1.5 p-3 flex-1">
        <p className="text-[12px] font-semibold text-[#1A1A1A] leading-snug line-clamp-2">{product.name}</p>

        {product.rating != null && (
          <div className="flex items-center gap-1">
            {[...Array(5)].map((_, i) => (
              <svg key={i} width="10" height="10" viewBox="0 0 24 24"
                fill={i < Math.round(product.rating!) ? '#FFBF4A' : 'none'}
                stroke={i < Math.round(product.rating!) ? '#FFBF4A' : 'rgba(0,0,0,0.12)'}
                strokeWidth="2"
              >
                <path d="M12 2L14.09 8.26L21 9.27L16 14.14L17.18 21.02L12 17.77L6.82 21.02L8 14.14L3 9.27L9.91 8.26L12 2Z"/>
              </svg>
            ))}
            <span className="text-[10px] font-medium text-black/35 ml-0.5">{product.rating}</span>
          </div>
        )}

        <div className="flex items-baseline gap-1">
          <span className="text-[10px] font-semibold text-[#E8772E]">Rs.</span>
          <span className="text-[15px] font-extrabold text-[#E8772E] font-[family-name:var(--font-nunito)]">{product.price?.toLocaleString()}</span>
        </div>

        {product.delivery && (
          <div className="flex items-center gap-1 text-[10px] text-black/40">
            <svg width="10" height="10" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
              <rect x="1" y="3" width="15" height="13"/>
              <polygon points="16 8 20 8 23 11 23 16 16 16 16 8"/>
              <circle cx="5.5" cy="18.5" r="2.5"/>
              <circle cx="18.5" cy="18.5" r="2.5"/>
            </svg>
            <span className="truncate">{product.delivery}</span>
          </div>
        )}

        {/* Actions */}
        <div className="flex items-center gap-1.5 mt-auto pt-1.5">
          <button
            onClick={() => onAddToCart?.(product)}
            className="flex-1 flex items-center justify-center gap-1 py-2 rounded-xl text-white text-[11px] font-bold transition-all hover:-translate-y-0.5 active:scale-97 bg-gradient-to-br from-[#E8772E] to-[#F5A44A] shadow-[0_3px_10px_rgba(232,119,46,0.30)]"
          >
            <svg width="10" height="10" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round">
              <line x1="12" y1="5" x2="12" y2="19"/><line x1="5" y1="12" x2="19" y2="12"/>
            </svg>
            Add
          </button>
          {product.url && (
            <a
              href={product.url}
              target="_blank"
              rel="noopener noreferrer"
              className="flex items-center justify-center w-8 h-8 rounded-xl border border-black/[0.09] bg-black/[0.025] text-black/40 hover:text-[#8C52FF] hover:border-[rgba(140,82,255,0.25)] hover:bg-[rgba(140,82,255,0.04)] transition-all no-underline"
            >
              <svg width="11" height="11" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                <path d="M18 13v6a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2h6"/>
                <polyline points="15 3 21 3 21 9"/>
                <line x1="10" y1="14" x2="21" y2="3"/>
              </svg>
            </a>
          )}
        </div>
      </div>
    </motion.div>
  );
}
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
      className="product-card"
      whileHover={{ scale: 1.02, y: -4 }}
      whileTap={{ scale: 0.98 }}
      transition={{ type: 'spring', stiffness: 300, damping: 20 }}
    >
      {/* Image */}
      <div className="product-img">
        {product.image ? (
          <img
            src={product.image}
            alt={product.name}
            onError={(e) => {
              (e.target as HTMLImageElement).style.display = 'none';
            }}
          />
        ) : (
          <div className="product-img-placeholder">
            <div className="product-img-placeholder-inner">
              <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="#FFC700" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round">
                <path d="M6 2L3 6v14a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2V6l-3-4z" />
                <line x1="3" y1="6" x2="21" y2="6" />
                <path d="M16 10a4 4 0 0 1-8 0" />
              </svg>
            </div>
          </div>
        )}
        {product.category && <div className="product-category">{product.category}</div>}
      </div>

      {/* Info */}
      <div className="product-info">
        <div className="product-name">{product.name}</div>

        {product.rating != null && (
          <div className="product-rating">
            {[...Array(5)].map((_, i) => (
              <svg
                key={i}
                width="11"
                height="11"
                viewBox="0 0 24 24"
                fill={i < Math.round(product.rating!) ? '#FFBF4A' : 'none'}
                stroke={i < Math.round(product.rating!) ? '#FFBF4A' : 'rgba(255,255,255,0.15)'}
                strokeWidth="2"
              >
                <path d="M12 2L14.09 8.26L21 9.27L16 14.14L17.18 21.02L12 17.77L6.82 21.02L8 14.14L3 9.27L9.91 8.26L12 2Z" />
              </svg>
            ))}
            <span>{product.rating}</span>
          </div>
        )}

        <div className="product-price">
          <span className="currency">Rs.</span>
          <span className="amount">{product.price?.toLocaleString()}</span>
        </div>

        {product.delivery && (
          <div className="product-delivery">
            <svg width="11" height="11" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
              <rect x="1" y="3" width="15" height="13" />
              <polygon points="16 8 20 8 23 11 23 16 16 16 16 8" />
              <circle cx="5.5" cy="18.5" r="2.5" />
              <circle cx="18.5" cy="18.5" r="2.5" />
            </svg>
            <span>{product.delivery}</span>
          </div>
        )}

        <div className="product-actions">
          <button className="product-btn add-btn" onClick={() => onAddToCart?.(product)}>
            <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round">
              <line x1="12" y1="5" x2="12" y2="19" />
              <line x1="5" y1="12" x2="19" y2="12" />
            </svg>
            Add to Cart
          </button>
          {product.url && (
            <a href={product.url} target="_blank" rel="noopener noreferrer" className="product-btn view-btn">
              <svg width="11" height="11" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                <path d="M18 13v6a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2h6" />
                <polyline points="15 3 21 3 21 9" />
                <line x1="10" y1="14" x2="21" y2="3" />
              </svg>
              View
            </a>
          )}
        </div>
      </div>
    </motion.div>
  );
}
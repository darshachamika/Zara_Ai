'use client';
import { motion } from 'framer-motion';
import ProductCard from './ProductCard';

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

interface Message {
  role: 'user' | 'assistant';
  content: string;
  products?: Product[];
  toolCalls?: { tool: string; args: Record<string, unknown> }[];
  isError?: boolean;
}

interface Props {
  message: Message;
  onAddToCart?: (product: Product) => void;
}

/* ── Tool badge data ── */
function getToolMeta(name: string) {
  if (name.includes('search'))
    return { sym: '⊕', label: 'Searching catalog', color: '#8C52FF', bg: 'rgba(140,82,255,0.06)', border: 'rgba(140,82,255,0.16)' };
  if (name.includes('categor'))
    return { sym: '◈', label: 'Loading categories', color: '#B57BFF', bg: 'rgba(181,123,255,0.06)', border: 'rgba(181,123,255,0.16)' };
  if (name.includes('delivery') || name.includes('quote'))
    return { sym: '◇', label: 'Checking delivery', color: '#8C52FF', bg: 'rgba(140,82,255,0.06)', border: 'rgba(140,82,255,0.16)' };
  if (name.includes('create') && name.includes('order'))
    return { sym: '◆', label: 'Creating order', color: '#FFC700', bg: 'rgba(255,199,0,0.06)', border: 'rgba(255,199,0,0.16)' };
  if (name.includes('track'))
    return { sym: '◎', label: 'Tracking order', color: '#FFC700', bg: 'rgba(255,199,0,0.06)', border: 'rgba(255,199,0,0.16)' };
  if (name.includes('detail'))
    return { sym: '◉', label: 'Loading details', color: '#B57BFF', bg: 'rgba(181,123,255,0.06)', border: 'rgba(181,123,255,0.16)' };
  return { sym: '⟡', label: name.replace(/_/g, ' '), color: '#FFC700', bg: 'rgba(255,199,0,0.06)', border: 'rgba(255,199,0,0.16)' };
}

/* ── Format content ── */
function formatContent(text: string) {
  const paragraphs = text.split(/\n\n+/);
  return paragraphs.map((para, pi) => {
    const lines = para.split('\n');
    const els = lines.map((line, li) => {
      const t = line.trim();

      // Numbered list
      if (/^\d+[\.\)]\s/.test(t)) {
        const num = t.match(/^\d+[\.\)]/)?.[0] || '';
        return (
          <span key={li} className="list-item">
            <span className="list-num">{num}</span>
            <span>{t.replace(/^\d+[\.\)]\s*/, '')}</span>
          </span>
        );
      }

      // Bullet
      if (/^[-•*]\s/.test(t)) {
        return (
          <span key={li} className="list-item">
            <span className="list-bullet">●</span>
            <span>{t.replace(/^[-•*]\s*/, '')}</span>
          </span>
        );
      }

      // Bold **text**
      if (t.includes('**')) {
        const parts = t.split(/\*\*(.*?)\*\*/g);
        return (
          <span key={li}>
            {parts.map((p, k) =>
              k % 2 === 1 ? (
                <strong key={k}>{p}</strong>
              ) : (
                p
              ),
            )}
            {li < lines.length - 1 && <br />}
          </span>
        );
      }

      return (
        <span key={li}>
          {line}
          {li < lines.length - 1 && <br />}
        </span>
      );
    });
    return <p key={pi}>{els}</p>;
  });
}

export default function MessageBubble({ message, onAddToCart }: Props) {
  const isUser = message.role === 'user';
  const isError = message.isError;

  return (
    <motion.div
      className={`msg-row ${isUser ? 'user' : 'assistant'}`}
      initial={{ opacity: 0, y: 8, x: isUser ? 8 : -8 }}
      animate={{ opacity: 1, y: 0, x: 0 }}
      transition={{ duration: 0.35, ease: [0.4, 0, 0.2, 1] }}
    >
      <div className="msg-wrapper">
        {/* Avatar */}
        {!isUser && (
          <div className="msg-avatar-row">
            <div className={`msg-avatar ${isError ? 'error' : 'normal'}`}>
              {isError ? '!' : 'K'}
            </div>
            <span className="msg-sender">{isError ? 'System' : 'Kapi'}</span>
          </div>
        )}

        {/* Tool badges */}
        {!isUser && message.toolCalls && message.toolCalls.length > 0 && (
          <div className="tool-badges">
            {message.toolCalls.map((tc, i) => {
              const meta = getToolMeta(tc.tool);
              return (
                <motion.div
                  key={i}
                  className="tool-badge"
                  style={{ background: meta.bg, border: `1px solid ${meta.border}`, color: meta.color }}
                  initial={{ opacity: 0, scale: 0.9 }}
                  animate={{ opacity: 1, scale: 1 }}
                  transition={{ delay: i * 0.05 }}
                >
                  <span style={{ fontFamily: 'serif' }}>{meta.sym}</span>
                  <span>{meta.label}</span>
                  <span className="badge-dot" />
                </motion.div>
              );
            })}
          </div>
        )}

        {/* Bubble */}
        <div
          className={`msg-bubble ${
            isUser ? 'user-bubble' : isError ? 'error-bubble' : 'assistant-bubble'
          }`}
        >
          {isError && (
            <div className="error-header">
              <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="#FF6B8A" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                <circle cx="12" cy="12" r="10" />
                <line x1="12" y1="8" x2="12" y2="12" />
                <line x1="12" y1="16" x2="12.01" y2="16" />
              </svg>
              Connection Issue
            </div>
          )}
          <div className="msg-content">{formatContent(message.content)}</div>
        </div>

        {/* Product cards */}
        {!isUser && message.products && message.products.length > 0 && (
          <div className="products-strip">
            <div className="products-scroll">
              {message.products.map((product, i) => (
                <motion.div
                  key={i}
                  initial={{ opacity: 0, scale: 0.92, y: 6 }}
                  animate={{ opacity: 1, scale: 1, y: 0 }}
                  transition={{ delay: i * 0.07 }}
                >
                  <ProductCard product={product} onAddToCart={onAddToCart} />
                </motion.div>
              ))}
            </div>
          </div>
        )}
      </div>
    </motion.div>
  );
}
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
  orderSummary?: {
    productName?: string;
    price?: number;
    deliveryFee?: number;
    total?: number;
    deliveryLocation?: string;
    paymentUrl?: string;
    orderNumber?: string;
  };
}

interface Props {
  message: Message;
  onAddToCart?: (product: Product) => void;
}

function getToolMeta(name: string) {
  if (name.includes('search'))    return { sym: '⊕', label: 'Searching catalog',  cls: 'bg-indigo-50 border border-indigo-100 text-indigo-600' };
  if (name.includes('categor'))   return { sym: '◈', label: 'Loading categories', cls: 'bg-purple-50 border border-purple-100 text-purple-600' };
  if (name.includes('delivery') || name.includes('quote'))
                                  return { sym: '◇', label: 'Checking delivery',  cls: 'bg-indigo-50 border border-indigo-100 text-indigo-600' };
  if (name.includes('create') && name.includes('order'))
                                  return { sym: '◆', label: 'Creating order',     cls: 'bg-amber-50 border border-amber-200 text-amber-600' };
  if (name.includes('track'))     return { sym: '◎', label: 'Tracking order',     cls: 'bg-amber-50 border border-amber-200 text-amber-600' };
  if (name.includes('detail'))    return { sym: '◉', label: 'Loading details',    cls: 'bg-purple-50 border border-purple-100 text-purple-600' };
  return { sym: '⟡', label: name.replace(/_/g, ' '), cls: 'bg-amber-50 border border-amber-200 text-amber-600' };
}

function extractPaymentInfo(text: string): { urls: string[]; orderNumber: string | null } {
  const urls: string[] = [];
  const re1 = /https?:\/\/(?:www\.)?kapruka\.com[^\s"')\]<>]+/gi;
  const re2 = /https?:\/\/[^\s"')\]<>]*kapruka[^\s"')\]<>]*/gi;
  let m: RegExpExecArray | null;
  while ((m = re1.exec(text)) !== null) { const u = m[0].replace(/[.,;:!?]+$/, ''); if (!urls.includes(u)) urls.push(u); }
  while ((m = re2.exec(text)) !== null) { const u = m[0].replace(/[.,;:!?]+$/, ''); if (!urls.includes(u)) urls.push(u); }
  const om = text.match(/order\s*(?:number|no|#|id)[:\s]*([A-Z0-9][\w-]{3,})/i)
           || text.match(/(KP[\w-]{4,})/i)
           || text.match(/\border[:\s]+(\d{5,})\b/i);
  return { urls, orderNumber: om ? om[1] : null };
}

function stripUrls(text: string): string {
  return text
    .replace(/https?:\/\/(?:www\.)?kapruka\.com[^\s"')\]<>]+/gi, '')
    .replace(/https?:\/\/[^\s"')\]<>]*kapruka[^\s"')\]<>]*/gi, '')
    .replace(/\n{3,}/g, '\n\n').trim();
}

function formatContent(text: string) {
  return text.split(/\n\n+/).map((para, pi) => {
    const lines = para.split('\n');
    const els = lines.map((line, li) => {
      const t = line.trim();
      if (/^\d+[.]\s/.test(t) || /^[-•*]\s/.test(t)) {
        const isBullet = /^[-•*]\s/.test(t);
        const num = !isBullet ? (t.match(/^\d+[.]/))?.[0] || '' : '';
        return (
          <span key={li} className="flex gap-2 py-0.5">
            {isBullet
              ? <span className="text-[#E8772E] text-[7px] mt-[7px] flex-shrink-0">●</span>
              : <span className="text-[#E8772E] font-semibold flex-shrink-0">{num}</span>}
            <span>{t.replace(/^(\d+\.|-|•|\*)\s*/, '')}</span>
          </span>
        );
      }
      if (t.includes('**')) {
        const parts = t.split(/\*\*(.*?)\*\*/g);
        return (
          <span key={li}>
            {parts.map((p, k) => k % 2 === 1 ? <strong key={k}>{p}</strong> : p)}
            {li < lines.length - 1 && <br />}
          </span>
        );
      }
      return <span key={li}>{line}{li < lines.length - 1 && <br />}</span>;
    });
    return <p key={pi} className="mb-1.5 last:mb-0">{els}</p>;
  });
}

export default function MessageBubble({ message, onAddToCart }: Props) {
  const isUser  = message.role === 'user';
  const isError = message.isError;

  const { urls: paymentUrls, orderNumber } = !isUser
    ? extractPaymentInfo(message.content)
    : { urls: [], orderNumber: null };

  const hasPayment    = paymentUrls.length > 0;
  const displayContent = hasPayment ? stripUrls(message.content) : message.content;
  const summary        = message.orderSummary;

  return (
    <motion.div
      className={`flex mb-1 ${isUser ? 'justify-end' : 'justify-start'}`}
      initial={{ opacity: 0, y: 8, x: isUser ? 8 : -8 }}
      animate={{ opacity: 1, y: 0, x: 0 }}
      transition={{ duration: 0.35, ease: [0.4, 0, 0.2, 1] }}
    >
      <div className={`max-w-[82%] flex flex-col ${isUser ? 'items-end' : 'items-start'}`}>

        {/* Avatar row */}
        {!isUser && (
          <div className="flex items-center gap-2 mb-1.5">
            <div className={`w-6.5 h-6.5 rounded-[8px] flex items-center justify-center font-bold text-[10px] text-white flex-shrink-0 ${isError ? 'bg-gradient-to-br from-[#FF6B8A] to-[#FF4757]' : 'bg-gradient-to-br from-[#E8772E] to-[#F5A44A]'}`}>
              {isError ? '!' : 'K'}
            </div>
            <span className="text-[11px] font-medium text-black/35">{isError ? 'System' : 'Kapko'}</span>
          </div>
        )}

        {/* Tool badges */}
        {!isUser && message.toolCalls && message.toolCalls.length > 0 && (
          <div className="flex flex-wrap gap-1.5 mb-2 ml-8">
            {message.toolCalls.map((tc, i) => {
              const meta = getToolMeta(tc.tool);
              return (
                <motion.div
                  key={i}
                  className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-[11px] font-medium ${meta.cls}`}
                  initial={{ opacity: 0, scale: 0.9 }}
                  animate={{ opacity: 1, scale: 1 }}
                  transition={{ delay: i * 0.05 }}
                >
                  <span className="font-serif">{meta.sym}</span>
                  <span>{meta.label}</span>
                  <span className="w-1 h-1 rounded-full bg-current animate-blink" />
                </motion.div>
              );
            })}
          </div>
        )}

        {/* Bubble */}
        <div className={`px-4 py-3 text-sm leading-relaxed break-words ${
          isUser
            ? 'rounded-[18px_18px_4px_18px] bg-[#E8772E] text-white shadow-[0_2px_10px_rgba(232,119,46,0.25)]'
            : isError
              ? 'rounded-[18px_18px_18px_4px] bg-[rgba(255,107,138,0.08)] border border-[rgba(255,107,138,0.15)] text-[#8A1F35] ml-8'
              : 'rounded-[18px_18px_18px_4px] bg-white/92 border border-black/[0.06] text-[#1A1A1A] shadow-[0_2px_8px_rgba(0,0,0,0.04)] ml-8'
        }`}>
          {isError && (
            <div className="flex items-center gap-2 mb-2 pb-2 border-b border-[rgba(255,107,138,0.12)] text-[11px] font-semibold text-[#FF6B8A]">
              <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="#FF6B8A" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                <circle cx="12" cy="12" r="10"/><line x1="12" y1="8" x2="12" y2="12"/><line x1="12" y1="16" x2="12.01" y2="16"/>
              </svg>
              Connection Issue
            </div>
          )}
          <div>{formatContent(displayContent)}</div>
        </div>

        {/* ── ORDER CONFIRMATION CARD ── */}
        {!isUser && (hasPayment || summary) && (
          <motion.div
            className="mt-2.5 ml-8 max-w-[380px] rounded-[18px] border border-[rgba(232,119,46,0.18)] p-4 flex flex-col gap-3 bg-gradient-to-br from-white/95 to-[#FEFAF5]/95 shadow-[0_4px_18px_rgba(232,119,46,0.08),0_1px_4px_rgba(0,0,0,0.04)]"
            initial={{ opacity: 0, y: 8, scale: 0.97 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            transition={{ delay: 0.15 }}
          >
            {/* Card header */}
            <div className="flex items-center gap-2.5">
              <div className="w-8 h-8 rounded-full flex items-center justify-center flex-shrink-0 bg-gradient-to-br from-[#2AB8A0] to-[#1E9C87] shadow-[0_3px_10px_rgba(42,184,160,0.30)]">
                <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="white" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round">
                  <polyline points="20 6 9 17 4 12"/>
                </svg>
              </div>
              <div className="flex items-center gap-2 flex-wrap">
                <span className="font-[family-name:var(--font-nunito)] text-sm font-extrabold text-[#1A1A1A]">Order Confirmed</span>
                {orderNumber && (
                  <span className="text-[11px] font-semibold text-[#2AB8A0] bg-[rgba(42,184,160,0.08)] border border-[rgba(42,184,160,0.18)] px-2.5 py-0.5 rounded-full">
                    #{orderNumber}
                  </span>
                )}
              </div>
            </div>

            {/* Order detail rows */}
            {summary && (
              <div className="flex flex-col gap-1.5 bg-black/[0.02] border border-black/[0.04] rounded-xl px-3 py-2.5">
                {summary.productName && (
                  <div className="flex items-start justify-between gap-2 text-[12px]">
                    <span className="flex items-center gap-1.5 text-black/40 font-medium whitespace-nowrap flex-shrink-0">
                      <svg width="11" height="11" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                        <path d="M6 2L3 6v14a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2V6l-3-4z"/><line x1="3" y1="6" x2="21" y2="6"/><path d="M16 10a4 4 0 0 1-8 0"/>
                      </svg>
                      Product
                    </span>
                    <span className="font-semibold text-[#1A1A1A] text-right">{summary.productName}</span>
                  </div>
                )}
                {summary.deliveryLocation && (
                  <div className="flex items-start justify-between gap-2 text-[12px]">
                    <span className="flex items-center gap-1.5 text-black/40 font-medium whitespace-nowrap flex-shrink-0">
                      <svg width="11" height="11" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                        <path d="M21 10c0 7-9 13-9 13s-9-6-9-13a9 9 0 0 1 18 0z"/><circle cx="12" cy="10" r="3"/>
                      </svg>
                      Delivery
                    </span>
                    <span className="font-semibold text-[#1A1A1A] text-right">{summary.deliveryLocation}</span>
                  </div>
                )}
                {(summary.price || summary.total) && (
                  <div className="flex items-start justify-between gap-2 text-[12px]">
                    <span className="flex items-center gap-1.5 text-black/40 font-medium whitespace-nowrap flex-shrink-0">
                      <svg width="11" height="11" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                        <line x1="12" y1="1" x2="12" y2="23"/><path d="M17 5H9.5a3.5 3.5 0 0 0 0 7h5a3.5 3.5 0 0 1 0 7H6"/>
                      </svg>
                      Total
                    </span>
                    <span className="font-bold text-[#E8772E] text-[13px]">Rs. {(summary.total || summary.price || 0).toLocaleString()}</span>
                  </div>
                )}
              </div>
            )}

            {/* Pay Now button */}
            {paymentUrls[0] && (
              <a
                href={paymentUrls[0]}
                target="_blank"
                rel="noopener noreferrer"
                className="flex items-center justify-center gap-2 py-3 px-4 rounded-2xl text-white font-[family-name:var(--font-nunito)] text-sm font-extrabold no-underline transition-all hover:-translate-y-0.5 active:scale-97 bg-gradient-to-br from-[#E8772E] to-[#F5A44A] shadow-[0_5px_16px_rgba(232,119,46,0.35)]"
              >
                <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                  <rect x="1" y="4" width="22" height="16" rx="2" ry="2"/><line x1="1" y1="10" x2="23" y2="10"/>
                </svg>
                Pay Now on Kapruka
                <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round">
                  <path d="M5 12h14M12 5l7 7-7 7"/>
                </svg>
              </a>
            )}

            <p className="flex items-center gap-1.5 text-[10.5px] text-black/35">
              <svg width="11" height="11" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                <circle cx="12" cy="12" r="10"/><line x1="12" y1="8" x2="12" y2="12"/><line x1="12" y1="16" x2="12.01" y2="16"/>
              </svg>
              Save your order number to track delivery later
            </p>
          </motion.div>
        )}

        {/* Product cards */}
        {!isUser && message.products && message.products.length > 0 && (
          <div className="mt-2.5 ml-8 w-[calc(100%-33px)]">
            <div className="flex gap-2.5 overflow-x-auto pb-1.5 scrollbar-hide">
              {message.products.map((product, i) => (
                <motion.div key={i} initial={{ opacity: 0, scale: 0.92, y: 6 }} animate={{ opacity: 1, scale: 1, y: 0 }} transition={{ delay: i * 0.07 }}>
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
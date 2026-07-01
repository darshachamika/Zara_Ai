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
  onCheckout?: () => void;
}

function getToolMeta(name: string) {
  if (name.includes('search'))    return { sym: '⊕', label: 'Searching catalog',  cls: 'bg-yellow-400/10 border border-yellow-400/20 text-yellow-300' };
  if (name.includes('categor'))   return { sym: '◈', label: 'Loading categories', cls: 'bg-purple-500/15 border border-purple-400/20 text-purple-300' };
  if (name.includes('delivery') || name.includes('quote'))
                                  return { sym: '◇', label: 'Checking delivery',  cls: 'bg-yellow-400/10 border border-yellow-400/20 text-yellow-300' };
  if (name.includes('create') && name.includes('order'))
                                  return { sym: '◆', label: 'Creating order',     cls: 'bg-yellow-400/15 border border-yellow-400/35 text-yellow-400' };
  if (name.includes('track'))     return { sym: '◎', label: 'Tracking order',     cls: 'bg-yellow-400/15 border border-yellow-400/35 text-yellow-400' };
  if (name.includes('detail'))    return { sym: '◉', label: 'Loading details',    cls: 'bg-purple-500/15 border border-purple-400/20 text-purple-300' };
  return { sym: '⟡', label: name.replace(/_/g, ' '), cls: 'bg-yellow-400/15 border border-yellow-400/35 text-yellow-400' };
}

function extractPaymentInfo(text: string): { urls: string[]; orderNumber: string | null } {
  const urls: string[] = [];
  const re1 = /https?:\/\/(?:www\.)?kapruka\.com[^\s"')\]<>]+/gi;
  const re2 = /https?:\/\/[^\s"')\]<>]*kapruka[^\s"')\]<>]*/gi;
  let m: RegExpExecArray | null;
  while ((m = re1.exec(text)) !== null) { const u = m[0].replace(/[.,;:!?()\]]+$/, '').replace(/&amp;/g, '&'); if (!urls.includes(u)) urls.push(u); }
  while ((m = re2.exec(text)) !== null) { const u = m[0].replace(/[.,;:!?()\]]+$/, '').replace(/&amp;/g, '&'); if (!urls.includes(u)) urls.push(u); }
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
          <span key={li} className="flex gap-2 py-0.5 text-white/90">
            {isBullet
              ? <span className="text-yellow-400 text-[7px] mt-[7px] flex-shrink-0">●</span>
              : <span className="text-yellow-400 font-bold flex-shrink-0">{num}</span>}
            <span>{t.replace(/^(\d+\.|-|•|\*)\s*/, '')}</span>
          </span>
        );
      }
      if (t.includes('**')) {
        const parts = t.split(/\*\*(.*?)\*\*/g);
        return (
          <span key={li} className="text-white/90">
            {parts.map((p, k) => k % 2 === 1 ? <strong key={k} className="text-yellow-300 font-extrabold">{p}</strong> : p)}
            {li < lines.length - 1 && <br />}
          </span>
        );
      }
      return <span key={li} className="text-white/90">{line}{li < lines.length - 1 && <br />}</span>;
    });
    return <p key={pi} className="mb-1.5 last:mb-0">{els}</p>;
  });
}

export default function MessageBubble({ message, onAddToCart, onCheckout }: Props) {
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
      className={`flex mb-2 ${isUser ? 'justify-end' : 'justify-start'}`}
      initial={{ opacity: 0, y: 8, x: isUser ? 8 : -8 }}
      animate={{ opacity: 1, y: 0, x: 0 }}
      transition={{ duration: 0.35, ease: [0.4, 0, 0.2, 1] }}
    >
      <div className={`max-w-[85%] flex flex-col ${isUser ? 'items-end' : 'items-start'}`}>

        {/* Avatar row */}
        {!isUser && (
          <div className="flex items-center gap-2 mb-1.5">
            <div className={`w-7 h-7 rounded-[9px] flex items-center justify-center flex-shrink-0 ${isError ? 'bg-gradient-to-br from-[#FF6B8A] to-[#FF4757]' : ''}`}
              style={!isError ? { background: 'linear-gradient(135deg, #7B2FFF 0%, #FFD700 100%)' } : {}}>
              {isError ? (
                <span className="font-bold text-[10px] text-white">!</span>
              ) : (
                <svg width="16" height="16" viewBox="0 0 32 32" fill="none">
                  {/* ── Kapruka Tree Canopy ── */}
                  <path d="M16 1.5 C11 1.5 8 4.5 8 9.5 C8 11 12 11.5 16 11.5 Z" fill="#1b318f" />
                  <path d="M14.5 11.5 L14.5 14 L16 14 L16 11.5 Z" fill="#1b318f" />
                  <path d="M16 11.5 L16 14 L17.5 14 L17.5 11.5 Z" fill="#39a935" />
                  
                  {/* Col 1 */}
                  <rect x="16.5" y="2.5" width="1.5" height="1.5" fill="#39a935" />
                  <rect x="16.5" y="5.5" width="1.5" height="1.5" fill="#1b318f" />
                  <rect x="16.5" y="8.5" width="1.5" height="1.5" fill="#39a935" />
                  {/* Col 2 */}
                  <rect x="18.5" y="1.5" width="1.5" height="1.5" fill="#1b318f" />
                  <rect x="18.5" y="4.5" width="1.5" height="1.5" fill="#39a935" />
                  <rect x="18.5" y="7.5" width="1.5" height="1.5" fill="#1b318f" />
                  <rect x="18.5" y="10.5" width="1.5" height="1.5" fill="#39a935" />
                  {/* Col 3 */}
                  <rect x="20.5" y="3.5" width="1.5" height="1.5" fill="#39a935" />
                  <rect x="20.5" y="6.5" width="1.5" height="1.5" fill="#1b318f" />
                  <rect x="20.5" y="9.5" width="1.5" height="1.5" fill="#39a935" />
                  {/* Col 4 */}
                  <rect x="22.5" y="5.5" width="1.5" height="1.5" fill="#1b318f" />
                  <rect x="22.5" y="8.5" width="1.5" height="1.5" fill="#39a935" />

                  {/* ── Robot Head Chassis ── */}
                  <rect x="6" y="14" width="20" height="15" rx="4" fill="white" fillOpacity="0.95" stroke="#1b318f" strokeWidth="1" />
                  <rect x="8" y="16" width="16" height="11" rx="2" fill="#0f172a" />
                  
                  <circle cx="12" cy="21.5" r="2.2" fill="#00D2FF" />
                  <circle cx="12.7" cy="20.7" r="0.7" fill="white" />
                  <circle cx="20" cy="21.5" r="2.2" fill="#00FF87" />
                  <circle cx="20.7" cy="20.7" r="0.7" fill="white" />

                  <path d="M12.5 24.5 Q16 26.5 19.5 24.5" stroke="#FFD700" strokeWidth="1.2" strokeLinecap="round" fill="none" />
                  
                  <rect x="3" y="18" width="3" height="7" rx="1.5" fill="#1b318f" />
                  <rect x="26" y="18" width="3" height="7" rx="1.5" fill="#39a935" />
                </svg>
              )}
            </div>
            <span className="text-[11px] font-bold text-white/40">{isError ? 'System' : 'Zara'}</span>
          </div>
        )}

        {/* Tool badges */}
        {!isUser && message.toolCalls && message.toolCalls.length > 0 && (
          <div className="flex flex-wrap gap-1.5 mb-2 ml-9">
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
                  <span className="w-1.5 h-1.5 rounded-full bg-current animate-blink" />
                </motion.div>
              );
            })}
          </div>
        )}

        {/* Bubble */}
        <div className={`px-4.5 py-3 text-[13.5px] sm:text-[14px] leading-relaxed break-words ${
          isUser
            ? 'rounded-[18px_18px_4px_18px] bg-gradient-to-br from-[#7B2FFF] to-[#5C1FFF] text-white shadow-[0_4px_14px_rgba(123,47,255,0.35)] border border-white/10'
            : isError
              ? 'rounded-[18px_18px_18px_4px] bg-[rgba(255,107,138,0.08)] border border-[rgba(255,107,138,0.15)] text-[#FF6B8A] ml-9'
              : 'rounded-[18px_18px_18px_4px] bg-white/[0.06] border border-white/[0.08] text-white shadow-[0_4px_16px_rgba(0,0,0,0.15)] ml-9 backdrop-blur-md'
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
            className="mt-3 ml-9 max-w-[380px] w-[calc(100%-36px)] rounded-2xl border border-white/[0.08] p-4.5 flex flex-col gap-3.5 bg-white/[0.05] backdrop-blur-md shadow-[0_8px_32px_rgba(0,0,0,0.20)]"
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
                <span className="font-[family-name:var(--font-nunito)] text-sm font-extrabold text-white">Order Confirmed</span>
                {orderNumber && (
                  <span className="text-[11px] font-semibold text-[#2AB8A0] bg-[#2AB8A0]/10 border border-[#2AB8A0]/20 px-2.5 py-0.5 rounded-full">
                    #{orderNumber}
                  </span>
                )}
              </div>
            </div>

            {/* Order detail rows */}
            {summary && (
              <div className="flex flex-col gap-1.5 bg-white/[0.02] border border-white/[0.04] rounded-xl px-3.5 py-3">
                {summary.productName && (
                  <div className="flex items-start justify-between gap-3 text-[12px]">
                    <span className="flex items-center gap-1.5 text-white/40 font-medium whitespace-nowrap flex-shrink-0">
                      <svg width="11" height="11" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                        <path d="M6 2L3 6v14a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2V6l-3-4z"/><line x1="3" y1="6" x2="21" y2="6"/><path d="M16 10a4 4 0 0 1-8 0"/>
                      </svg>
                      Product
                    </span>
                    <span className="font-semibold text-white/90 text-right line-clamp-1">{summary.productName}</span>
                  </div>
                )}
                {summary.deliveryLocation && (
                  <div className="flex items-start justify-between gap-3 text-[12px]">
                    <span className="flex items-center gap-1.5 text-white/40 font-medium whitespace-nowrap flex-shrink-0">
                      <svg width="11" height="11" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                        <path d="M21 10c0 7-9 13-9 13s-9-6-9-13a9 9 0 0 1 18 0z"/><circle cx="12" cy="10" r="3"/>
                      </svg>
                      Delivery
                    </span>
                    <span className="font-semibold text-white/90 text-right">{summary.deliveryLocation}</span>
                  </div>
                )}
                {(summary.price || summary.total) && (
                  <div className="flex items-start justify-between gap-3 text-[12px]">
                    <span className="flex items-center gap-1.5 text-white/40 font-medium whitespace-nowrap flex-shrink-0">
                      <svg width="11" height="11" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                        <line x1="12" y1="1" x2="12" y2="23"/><path d="M17 5H9.5a3.5 3.5 0 0 0 0 7h5a3.5 3.5 0 0 1 0 7H6"/>
                      </svg>
                      Total
                    </span>
                    <span className="font-extrabold text-yellow-400 text-[14px]">Rs. {(summary.total || summary.price || 0).toLocaleString()}</span>
                  </div>
                )}
              </div>
            )}

            {/* Pay Now button - Yellow/Gold matching Yellow & Purple theme */}
            {paymentUrls[0] && (
              <a
                href={paymentUrls[0]}
                target="_blank"
                rel="noopener noreferrer"
                className="flex items-center justify-center gap-2 py-3 px-4 rounded-2xl text-[#3B0764] font-[family-name:var(--font-nunito)] text-[14px] font-black no-underline transition-all hover:-translate-y-0.5 active:scale-97 cursor-pointer"
                style={{
                  background: 'linear-gradient(135deg, #FFD700 0%, #F59E0B 100%)',
                  boxShadow: '0 6px 20px rgba(123, 47, 255, 0.40)',
                }}
              >
                <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round">
                  <rect x="1" y="4" width="22" height="16" rx="2" ry="2"/><line x1="1" y1="10" x2="23" y2="10"/>
                </svg>
                Pay Now on Kapruka
                <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round">
                  <path d="M5 12h14M12 5l7 7-7 7"/>
                </svg>
              </a>
            )}

            <p className="flex items-center gap-1.5 text-[10.5px] text-white/30">
              <svg width="11" height="11" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                <circle cx="12" cy="12" r="10"/><line x1="12" y1="8" x2="12" y2="12"/><line x1="12" y1="16" x2="12.01" y2="16"/>
              </svg>
              Save your order number to track delivery later
            </p>
          </motion.div>
        )}

        {/* ── GLOWING CHECKOUT BUTTON CARD ── */}
        {!isUser && message.toolCalls && message.toolCalls.some(tc => tc.tool === 'show_checkout_button') && (
          <motion.div
            className="mt-3 ml-9 max-w-[380px] w-[calc(100%-36px)] rounded-2xl border border-yellow-400/20 p-4.5 flex flex-col gap-3.5 bg-white/[0.05] backdrop-blur-md shadow-[0_8px_32px_rgba(0,0,0,0.20)] relative overflow-hidden"
            initial={{ opacity: 0, y: 8, scale: 0.97 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            transition={{ delay: 0.15 }}
          >
            {/* Ambient glowing pulse ring behind/around the button */}
            <div className="absolute -inset-10 bg-radial from-yellow-400/20 to-transparent blur-2xl opacity-70 animate-pulse pointer-events-none" />

            <div className="flex items-center gap-2.5 z-10">
              <div className="w-8 h-8 rounded-full flex items-center justify-center flex-shrink-0 bg-gradient-to-br from-[#FFD700] to-[#F59E0B] shadow-[0_3px_10px_rgba(255,215,0,0.30)]">
                <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="#3B0764" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round">
                  <circle cx="9" cy="21" r="1"/><circle cx="20" cy="21" r="1"/>
                  <path d="M1 1h4l2.68 13.39a2 2 0 0 0 2 1.61h9.72a2 2 0 0 0 2-1.61L23 6H6"/>
                </svg>
              </div>
              <span className="font-[family-name:var(--font-nunito)] text-sm font-extrabold text-white">Ready for Checkout</span>
            </div>

            <p className="text-[12.5px] text-white/70 leading-normal z-10">
              Click the button below to secure your items and enter delivery details.
            </p>

            <motion.button
              onClick={() => onCheckout?.()}
              className="z-10 flex items-center justify-center gap-2.5 py-3.5 px-5 rounded-2xl text-[#3B0764] font-[family-name:var(--font-nunito)] text-[14.5px] font-black transition-all cursor-pointer relative group overflow-hidden border border-yellow-300/35"
              style={{
                background: 'linear-gradient(135deg, #FFD700 0%, #F59E0B 100%)',
                boxShadow: '0 0 15px rgba(255, 215, 0, 0.4), 0 0 30px rgba(123, 47, 255, 0.3)',
              }}
              whileHover={{ 
                scale: 1.03,
                boxShadow: '0 0 25px rgba(255, 215, 0, 0.65), 0 0 45px rgba(123, 47, 255, 0.55)',
                y: -1
              }}
              whileTap={{ scale: 0.98 }}
            >
              {/* Shimmering shine overlay */}
              <div className="absolute inset-0 w-full h-full bg-gradient-to-r from-transparent via-white/40 to-transparent -translate-x-full group-hover:animate-shimmer" style={{ backgroundSize: '200% 100%' }} />
              
              <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round">
                <rect x="1" y="4" width="22" height="16" rx="2" ry="2"/><line x1="1" y1="10" x2="23" y2="10"/>
              </svg>
              <span>Proceed to Secure Checkout</span>
              <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round">
                <path d="M5 12h14M12 5l7 7-7 7"/>
              </svg>
            </motion.button>
          </motion.div>
        )}

        {/* Product cards - Cascade downfall 2-column grid layout */}
        {!isUser && message.products && message.products.length > 0 && (
          <div className="mt-3 ml-9 w-[calc(100%-36px)] max-w-[420px]">
            <div className="grid grid-cols-2 gap-3">
              {message.products.map((product, i) => (
                <motion.div
                  key={i}
                  initial={{ opacity: 0, y: -20, scale: 0.95 }}
                  animate={{ opacity: 1, y: 0, scale: 1 }}
                  transition={{
                    type: 'spring',
                    stiffness: 180,
                    damping: 18,
                    delay: i * 0.12
                  }}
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
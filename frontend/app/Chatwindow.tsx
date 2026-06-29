'use client';
import { useState, useRef, useEffect, useCallback } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import MessageBubble from './Messagebubble';
import CheckoutModal, { DeliveryDetails } from './CheckoutModal';
import TrackingPanel from './TrackingPanel';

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

type Language = 'English' | 'සිංහල' | 'Singlish';
const LANGUAGES: Language[] = ['English', 'සිංහල', 'Singlish'];

const SUGGESTIONS = [
  { icon: '🎂', text: 'Find a birthday cake for delivery to Colombo tomorrow' },
  { icon: '🎁', text: 'Gift ideas for amma under LKR 5000' },
  { icon: '📦', text: 'Track my order — KP123456' },
];

const BACKEND = process.env.NEXT_PUBLIC_BACKEND_URL || 'http://127.0.0.1:5000';

export default function ChatWindow() {
  const [messages, setMessages] = useState<Message[]>([]);
  const [input, setInput] = useState('');
  const [loading, setLoading] = useState(false);
  const [cart, setCart] = useState<Product[]>([]);
  const [cartOpen, setCartOpen] = useState(false);
  const [sidebarOpen, setSidebarOpen] = useState(false);
  const [status, setStatus] = useState<'connected' | 'checking' | 'error'>('checking');
  const [language, setLanguage] = useState<Language>('English');
  const [langOpen, setLangOpen] = useState(false);
  const [checkoutOpen, setCheckoutOpen] = useState(false);
  const [trackingOpen, setTrackingOpen] = useState(false);
  const [paymentLink, setPaymentLink] = useState<string | null>(null);
  const [orderNumber, setOrderNumber] = useState<string | null>(null);
  const [checkoutLoading, setCheckoutLoading] = useState(false);
  const [autoFillNotice, setAutoFillNotice] = useState<string | null>(null);
  const bottomRef = useRef<HTMLDivElement>(null);
  const textareaRef = useRef<HTMLTextAreaElement>(null);
  const langRef = useRef<HTMLDivElement>(null);

  const hasStarted = messages.length > 0;

  /* ── Parse order summary from AI reply ── */
  const parseOrderSummary = useCallback((reply: string) => {
    const payUrlMatch =
      reply.match(/https?:\/\/(?:www\.)?kapruka\.com[^\s"')\]<>]+/i) ||
      reply.match(/https?:\/\/[^\s"')\]<>]*kapruka[^\s"')\]<>]*/i);
    if (!payUrlMatch) return null;
    const paymentUrl = payUrlMatch[0].replace(/[.,;:!?]+$/, '');

    const orderMatch =
      reply.match(/order\s*(?:number|no|#|id)[:\s]*([A-Z0-9][\w-]{3,})/i) ||
      reply.match(/(KP[\w-]{4,})/i) ||
      reply.match(/\border[:\s]+(\d{5,})\b/i);
    const orderNumber = orderMatch ? orderMatch[1] : undefined;

    const productMatch =
      reply.match(/(?:product|item)[:\s]+([^\n,]+)/i) ||
      reply.match(/successfully (?:added|ordered|placed)[:\s]+([^\n,.]+)/i);
    const productName = productMatch ? productMatch[1].trim() : undefined;

    const priceMatch = reply.match(/(?:^|\n)[-•*]?\s*Price[:\s]+(?:Rs\.?\s*)?(\d[\d,]+)/im);
    const price = priceMatch ? parseInt(priceMatch[1].replace(/,/g, '')) : undefined;

    const feeMatch = reply.match(/Delivery\s*Fee[:\s]+(?:Rs\.?\s*)?(\d[\d,]+)/i);
    const deliveryFee = feeMatch ? parseInt(feeMatch[1].replace(/,/g, '')) : undefined;

    const totalMatch = reply.match(/Total[:\s]+(?:Rs\.?\s*)?(\d[\d,]+)/i);
    const total = totalMatch ? parseInt(totalMatch[1].replace(/,/g, '')) : undefined;

    const locMatch = reply.match(/Delivery\s*Location[:\s]+([^\n]+)/i);
    const deliveryLocation = locMatch ? locMatch[1].trim() : undefined;

    return { paymentUrl, orderNumber, productName, price, deliveryFee, total, deliveryLocation };
  }, []);

  /* ── Health check ── */
  useEffect(() => {
    const check = async () => {
      try {
        const r = await fetch(`${BACKEND}/api/health`, { signal: AbortSignal.timeout(5000) });
        setStatus(r.ok ? 'connected' : 'error');
      } catch {
        setStatus('error');
      }
    };
    check();
    const id = setInterval(check, 30000);
    return () => clearInterval(id);
  }, []);

  /* ── Auto-scroll ── */
  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages, loading]);

  /* ── Textarea auto-height ── */
  useEffect(() => {
    const el = textareaRef.current;
    if (el) {
      el.style.height = 'auto';
      el.style.height = Math.min(el.scrollHeight, 120) + 'px';
    }
  }, [input]);

  /* ── Close lang dropdown on outside click ── */
  useEffect(() => {
    const handler = (e: MouseEvent) => {
      if (langRef.current && !langRef.current.contains(e.target as Node)) setLangOpen(false);
    };
    document.addEventListener('mousedown', handler);
    return () => document.removeEventListener('mousedown', handler);
  }, []);

  /* ── Clear auto-fill notice ── */
  useEffect(() => {
    if (autoFillNotice) {
      const t = setTimeout(() => setAutoFillNotice(null), 4000);
      return () => clearTimeout(t);
    }
  }, [autoFillNotice]);

  const parseProducts = (content: string) => {
    try {
      const m = content.match(/```json\n([\s\S]*?)\n```/);
      if (m) {
        const d = JSON.parse(m[1]);
        return Array.isArray(d) ? d : d.products || [];
      }
    } catch { /* ignore */ }
    return [];
  };

  /* ── Auto-fill cart when agent detects buy intent ── */
  const autoFillCart = useCallback((products: Product[], toolCalls: { tool: string; args: Record<string, unknown> }[]) => {
    const isAddIntent = toolCalls.some(tc =>
      tc.tool?.includes('add_to_cart') ||
      tc.tool?.includes('buy') ||
      tc.tool?.includes('purchase') ||
      tc.tool?.includes('select_product')
    );
    if (isAddIntent && products.length > 0) {
      setCart(prev => {
        const newItems = products.filter(p => !prev.some(e => e.name === p.name));
        if (newItems.length > 0) {
          setAutoFillNotice(`✨ ${newItems.length} item${newItems.length > 1 ? 's' : ''} auto-added to cart`);
          setCartOpen(true);
          return [...prev, ...newItems];
        }
        return prev;
      });
    }
  }, []);

  const sendMessage = useCallback(async (text?: string) => {
    const userText = text || input.trim();
    if (!userText || loading) return;
    setInput('');

    const userMsg: Message = { role: 'user', content: userText };
    setMessages(prev => [...prev, userMsg]);
    setLoading(true);

    try {
      const apiMsgs = [...messages, userMsg].map(m => ({ role: m.role, content: m.content }));
      const ctrl = new AbortController();
      const timer = setTimeout(() => ctrl.abort(), 60000);

      const res = await fetch(`${BACKEND}/api/chat`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ messages: apiMsgs }),
        signal: ctrl.signal,
      });
      clearTimeout(timer);
      if (!res.ok) throw new Error(`Server ${res.status}`);
      const data = await res.json();
      if (data.error) throw new Error(data.error);

      const products = parseProducts(data.reply);
      const clean = data.reply.replace(/```json\n[\s\S]*?\n```/g, '').trim();
      const toolCalls = data.tool_calls || [];

      const isOrderCreated = toolCalls.some(
        (tc: { tool: string }) => tc.tool?.includes('create_order')
      );
      const orderSummary = parseOrderSummary(data.reply);
      if (isOrderCreated && orderSummary?.productName && orderSummary?.price) {
        setCart(prev => {
          const alreadyIn = prev.some(p => p.name === orderSummary.productName);
          if (alreadyIn) return prev;
          return [...prev, { name: orderSummary.productName!, price: orderSummary.price! }];
        });
      }

      // Auto-fill cart from agent tool calls
      autoFillCart(products, toolCalls);

      setMessages(prev => [
        ...prev,
        {
          role: 'assistant',
          content: clean,
          products: products.length > 0 ? products : undefined,
          toolCalls,
          isError: data.had_error || false,
          orderSummary: orderSummary || undefined,
        },
      ]);
      setStatus('connected');
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : 'Unknown error';
      const isNet = msg.includes('Failed to fetch') || msg.includes('abort');
      setMessages(prev => [
        ...prev,
        {
          role: 'assistant',
          content: isNet
            ? 'Unable to reach the server. Please make sure the backend is running on port 5000 and try again.'
            : `Something went wrong. ${msg}`,
          isError: true,
        },
      ]);
      if (isNet) setStatus('error');
    } finally {
      setLoading(false);
    }
  }, [input, loading, messages, parseOrderSummary, autoFillCart]);

  const handleCheckout = useCallback(async (details: DeliveryDetails) => {
    setCheckoutLoading(true);
    setPaymentLink(null);
    setOrderNumber(null);
    try {
      const cartMsg = cart.map(p => `${p.name} (Rs. ${p.price})`).join(', ');
      const total = cart.reduce((s, p) => s + p.price, 0);
      const prompt = [
        `Place a guest checkout order on Kapruka with the following details:`,
        `- Items: ${cartMsg}`,
        `- Customer Name: ${details.name}`,
        `- Phone: ${details.phone}`,
        `- Email: ${details.email}`,
        `- Delivery City: ${details.city}`,
        `- Delivery Address: ${details.address}`,
        `- Delivery Date: ${details.date}`,
        `- Estimated Total: Rs. ${total}`,
        `Please use the kapruka_create_order tool and provide me with the payment link and order number.`,
      ].join('\n');

      const res = await fetch(`${BACKEND}/api/chat`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          messages: [
            ...messages.map(m => ({ role: m.role, content: m.content })),
            { role: 'user', content: prompt },
          ],
        }),
      });
      const data = await res.json();
      const reply: string = data.reply || '';
      const summary = parseOrderSummary(reply);
      if (summary?.paymentUrl) setPaymentLink(summary.paymentUrl);
      if (summary?.orderNumber) setOrderNumber(summary.orderNumber);

      const displayReply = summary?.paymentUrl
        ? reply.replace(summary.paymentUrl, '').replace(/\n{3,}/g, '\n\n').trim()
        : reply;

      setMessages(prev => [
        ...prev,
        {
          role: 'assistant',
          content: displayReply,
          toolCalls: data.tool_calls || [],
          orderSummary: summary ? { ...summary, deliveryLocation: details.city } : undefined,
        },
      ]);
    } catch {
      setPaymentLink(null);
    } finally {
      setCheckoutLoading(false);
    }
  }, [cart, messages, parseOrderSummary]);

  const handleKeyDown = (e: React.KeyboardEvent) => {
    if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); sendMessage(); }
  };

  const addToCart = (product: Product) => {
    setCart(p => {
      const alreadyIn = p.some(e => e.name === product.name);
      if (!alreadyIn) {
        setAutoFillNotice(`🛒 "${product.name}" added to cart`);
        return [...p, product];
      }
      return p;
    });
    setCartOpen(true);
  };

  const cartTotal = cart.reduce((s, p) => s + (p.price || 0), 0);
  const isOffline = status === 'error';

  // Robot Logo SVG component for reuse
  const RobotLogo = ({ size = 24, color = '#FFD700' }: { size?: number; color?: string }) => (
    <svg width={size} height={size} viewBox="0 0 32 32" fill="none">
      {/* Robot head */}
      <rect x="7" y="9" width="18" height="13" rx="3" fill="white" fillOpacity="0.95"/>
      {/* Eyes */}
      <circle cx="12" cy="15" r="2.2" fill={color}/>
      <circle cx="20" cy="15" r="2.2" fill={color}/>
      {/* Eye shine */}
      <circle cx="12.8" cy="14.2" r="0.7" fill="white"/>
      <circle cx="20.8" cy="14.2" r="0.7" fill="white"/>
      {/* Mouth/smile */}
      <path d="M12 19.5 Q16 21.5 20 19.5" stroke={color} strokeWidth="1.4" strokeLinecap="round" fill="none"/>
      {/* Antenna */}
      <line x1="16" y1="9" x2="16" y2="5" stroke="white" strokeWidth="1.5" strokeLinecap="round"/>
      <circle cx="16" cy="4" r="1.5" fill={color}/>
      {/* Ears */}
      <rect x="4" y="12" width="3" height="5" rx="1.5" fill="white" fillOpacity="0.7"/>
      <rect x="25" y="12" width="3" height="5" rx="1.5" fill="white" fillOpacity="0.7"/>
    </svg>
  );

  return (
    <div className="flex h-screen w-full overflow-hidden" style={{ background: 'linear-gradient(145deg, #1A0A2E 0%, #16213E 40%, #0F3460 100%)' }}>

      {/* Ambient background blobs */}
      <div className="pointer-events-none fixed inset-0 z-0 overflow-hidden">
        <div className="absolute -top-32 -left-32 w-96 h-96 rounded-full opacity-30"
          style={{ background: 'radial-gradient(circle, rgba(255,215,0,0.20) 0%, transparent 70%)' }} />
        <div className="absolute -bottom-32 -right-32 w-[500px] h-[500px] rounded-full opacity-20"
          style={{ background: 'radial-gradient(circle, rgba(140,82,255,0.20) 0%, transparent 70%)' }} />
        <div className="absolute top-1/2 left-1/4 w-80 h-80 rounded-full opacity-15"
          style={{ background: 'radial-gradient(circle, rgba(200,160,255,0.15) 0%, transparent 70%)' }} />
      </div>

      {/* ═══════════════════════════════════════
          SIDEBAR TOGGLE BUTTON (desktop)
      ═══════════════════════════════════════ */}
      <AnimatePresence>
        {!sidebarOpen && (
          <motion.button
            className="fixed left-4 top-1/2 -translate-y-1/2 z-30 hidden lg:flex flex-col items-center gap-1 px-2 py-3 rounded-2xl shadow-2xl cursor-pointer"
            style={{
              background: 'linear-gradient(135deg, #7B2FFF 0%, #FFD700 100%)',
              boxShadow: '0 8px 32px rgba(123,47,255,0.45)',
            }}
            onClick={() => setSidebarOpen(true)}
            initial={{ opacity: 0, x: -20 }}
            animate={{ opacity: 1, x: 0 }}
            exit={{ opacity: 0, x: -20 }}
            whileHover={{ scale: 1.08 }}
            whileTap={{ scale: 0.95 }}
            title="Open Menu"
          >
            <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="white" strokeWidth="2.5" strokeLinecap="round">
              <line x1="3" y1="6" x2="21" y2="6"/>
              <line x1="3" y1="12" x2="21" y2="12"/>
              <line x1="3" y1="18" x2="21" y2="18"/>
            </svg>
          </motion.button>
        )}
      </AnimatePresence>

      {/* ═══════════════════════════════════════
          LEFT SIDEBAR PANEL (slide-in toggle)
      ═══════════════════════════════════════ */}
      <AnimatePresence>
      {sidebarOpen && (
        <>
          {/* Backdrop */}
          <motion.div
            className="fixed inset-0 z-20 lg:hidden"
            style={{ background: 'rgba(0,0,0,0.5)' }}
            initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}
            onClick={() => setSidebarOpen(false)}
          />
          <motion.aside
            className="fixed left-0 top-0 bottom-0 z-30 flex flex-col w-72 xl:w-80 flex-shrink-0 border-r border-white/[0.08]"
            style={{ background: 'rgba(20,10,40,0.97)', backdropFilter: 'blur(24px)' }}
            initial={{ x: '-100%' }}
            animate={{ x: 0 }}
            exit={{ x: '-100%' }}
            transition={{ type: 'spring', damping: 28, stiffness: 240 }}
          >

        {/* Brand */}
        <div className="flex items-center gap-3 px-6 py-5 border-b border-white/[0.06]">
          <div className="relative w-14 h-14 rounded-2xl flex items-center justify-center shadow-lg flex-shrink-0"
            style={{ background: 'linear-gradient(135deg, #7B2FFF 0%, #FFD700 100%)', boxShadow: '0 6px 20px rgba(123,47,255,0.45)' }}>
            <RobotLogo size={32} color="#FFD700" />
            {/* Hii speech bubble */}
            <div className="absolute -top-2 -right-2 bg-yellow-400 text-purple-900 text-[8px] font-black px-1.5 py-0.5 rounded-full shadow-md leading-none">
              Hii!
            </div>
          </div>
          <div>
            <h1 className="font-extrabold text-[18px] text-white leading-none" style={{ fontFamily: 'Nunito, sans-serif' }}>Kapi</h1>
            <div className="flex items-center gap-1.5 mt-1">
              <span className={`w-2 h-2 rounded-full flex-shrink-0 ${isOffline ? 'bg-red-400' : 'bg-yellow-400 animate-blink'}`} />
              <span className={`text-[11px] font-semibold ${isOffline ? 'text-red-400' : 'text-yellow-400'}`}>
                {isOffline ? 'Offline' : 'Online'}
              </span>
            </div>
          </div>
          {/* Close sidebar button */}
          <button
            onClick={() => setSidebarOpen(false)}
            className="ml-auto w-8 h-8 rounded-xl flex items-center justify-center text-white/40 hover:text-white hover:bg-white/10 transition-all"
          >
            <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
              <line x1="18" y1="6" x2="6" y2="18"/><line x1="6" y1="6" x2="18" y2="18"/>
            </svg>
          </button>
        </div>

        {/* Quick Actions */}
        <div className="px-4 py-4 flex flex-col gap-2">
          <p className="text-[10px] font-bold uppercase tracking-[0.1em] text-white/30 px-2 mb-1">Quick Actions</p>
          
          <button
            onClick={() => { setTrackingOpen(true); setSidebarOpen(false); }}
            className="flex items-center gap-3 px-4 py-3 rounded-2xl text-[13px] font-semibold text-white/80 transition-all group hover:bg-white/10 hover:text-white"
          >
            <div className="w-8 h-8 rounded-xl flex items-center justify-center flex-shrink-0 transition-all group-hover:scale-110"
              style={{ background: 'linear-gradient(135deg, rgba(123,47,255,0.35), rgba(255,215,0,0.15))' }}>
              <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="#FFD700" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                <circle cx="12" cy="12" r="10"/><circle cx="12" cy="12" r="3"/>
                <line x1="12" y1="2" x2="12" y2="5"/><line x1="12" y1="19" x2="12" y2="22"/>
                <line x1="2" y1="12" x2="5" y2="12"/><line x1="19" y1="12" x2="22" y2="12"/>
              </svg>
            </div>
            <span>Track Order</span>
            <svg className="ml-auto opacity-0 group-hover:opacity-100 transition-all" width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="#FFD700" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
              <path d="M5 12h14M12 5l7 7-7 7"/>
            </svg>
          </button>

          <button
            onClick={() => { setCartOpen(true); setSidebarOpen(false); }}
            className="relative flex items-center gap-3 px-4 py-3 rounded-2xl text-[13px] font-semibold text-white/80 transition-all group hover:bg-white/10 hover:text-white"
          >
            <div className="w-8 h-8 rounded-xl flex items-center justify-center flex-shrink-0 transition-all group-hover:scale-110"
              style={{ background: 'linear-gradient(135deg, rgba(123,47,255,0.35), rgba(255,215,0,0.15))' }}>
              <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="#FFD700" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                <circle cx="9" cy="21" r="1"/><circle cx="20" cy="21" r="1"/>
                <path d="M1 1h4l2.68 13.39a2 2 0 0 0 2 1.61h9.72a2 2 0 0 0 2-1.61L23 6H6"/>
              </svg>
            </div>
            <span>My Cart</span>
            {cart.length > 0 && (
              <span className="ml-auto px-2 py-0.5 rounded-full text-[10px] font-bold text-purple-900"
                style={{ background: 'linear-gradient(135deg, #FFD700, #FFA500)' }}>
                {cart.length}
              </span>
            )}
            {cart.length === 0 && (
              <svg className="ml-auto opacity-0 group-hover:opacity-100 transition-all" width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="#FFD700" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                <path d="M5 12h14M12 5l7 7-7 7"/>
              </svg>
            )}
          </button>

          {cart.length > 0 && (
            <motion.button
              onClick={() => { setCartOpen(false); setPaymentLink(null); setOrderNumber(null); setCheckoutLoading(false); setCheckoutOpen(true); setSidebarOpen(false); }}
              className="flex items-center gap-3 px-4 py-3 rounded-2xl text-[13px] font-bold text-purple-900 transition-all"
              style={{ background: 'linear-gradient(135deg, #FFD700 0%, #FFA500 100%)', boxShadow: '0 4px 14px rgba(255,215,0,0.35)' }}
              whileHover={{ y: -1, boxShadow: '0 6px 18px rgba(255,215,0,0.45)' }}
              whileTap={{ scale: 0.97 }}
              initial={{ opacity: 0, y: 6 }}
              animate={{ opacity: 1, y: 0 }}
            >
              <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                <rect x="1" y="4" width="22" height="16" rx="2" ry="2"/><line x1="1" y1="10" x2="23" y2="10"/>
              </svg>
              Checkout · Rs. {cartTotal.toLocaleString()}
            </motion.button>
          )}
        </div>

        {/* Separator */}
        <div className="mx-4 border-t border-white/[0.08]" />

        {/* Recent chats / Suggestions */}
        <div className="flex-1 overflow-y-auto scrollbar-thin px-4 py-4">
          <p className="text-[10px] font-bold uppercase tracking-[0.1em] text-white/30 px-2 mb-3">Try asking</p>
          <div className="flex flex-col gap-1.5">
            {SUGGESTIONS.map((s, i) => (
              <motion.button
                key={i}
                onClick={() => { sendMessage(s.text); setSidebarOpen(false); }}
                className="flex items-start gap-2.5 px-3 py-2.5 rounded-xl text-left text-[12px] font-medium text-white/70 transition-all hover:bg-white/10 hover:text-white group"
                initial={{ opacity: 0, x: -8 }}
                animate={{ opacity: 1, x: 0 }}
                transition={{ delay: 0.1 + i * 0.06 }}
              >
                <span className="text-[16px] flex-shrink-0 mt-0.5">{s.icon}</span>
                <span className="leading-snug line-clamp-2">{s.text}</span>
              </motion.button>
            ))}
          </div>
        </div>

        {/* Language + New Chat */}
        <div className="px-4 py-4 border-t border-white/[0.08] flex items-center gap-2">
          <div className="relative flex-1" ref={langRef}>
            <button
              onClick={() => setLangOpen(v => !v)}
              className="flex items-center gap-2 px-3 py-2 rounded-xl border border-white/10 bg-white/10 text-white text-[12px] font-semibold w-full hover:bg-white/20 transition-all"
            >
              <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="#FFD700" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                <circle cx="12" cy="12" r="10"/><path d="M2 12h20M12 2a15.3 15.3 0 0 1 4 10 15.3 15.3 0 0 1-4 10 15.3 15.3 0 0 1-4-10 15.3 15.3 0 0 1 4-10z"/>
              </svg>
              {language}
              <svg className="ml-auto" width="10" height="10" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round">
                <path d="M6 9l6 6 6-6"/>
              </svg>
            </button>
            <AnimatePresence>
              {langOpen && (
                <motion.div
                  className="absolute bottom-full mb-1.5 left-0 right-0 rounded-2xl shadow-xl border border-white/10 overflow-hidden z-50"
                  style={{ background: 'rgba(30,15,60,0.98)', backdropFilter: 'blur(20px)' }}
                  initial={{ opacity: 0, y: 6, scale: 0.96 }}
                  animate={{ opacity: 1, y: 0, scale: 1 }}
                  exit={{ opacity: 0, y: 6, scale: 0.96 }}
                  transition={{ duration: 0.15 }}
                >
                  {LANGUAGES.map(lang => (
                    <button
                      key={lang}
                      onClick={() => { setLanguage(lang); setLangOpen(false); }}
                      className={`flex items-center justify-between w-full px-4 py-3 text-[13px] font-medium text-left hover:bg-white/10 transition-colors ${language === lang ? 'text-yellow-400 font-semibold' : 'text-white/70'}`}
                    >
                      {lang}
                      {language === lang && (
                        <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="#FFD700" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round">
                          <polyline points="20 6 9 17 4 12"/>
                        </svg>
                      )}
                    </button>
                  ))}
                </motion.div>
              )}
            </AnimatePresence>
          </div>
          <button
            onClick={() => { setMessages([]); setCart([]); setSidebarOpen(false); }}
            title="New chat"
            className="w-9 h-9 rounded-xl border border-white/10 bg-white/10 text-white flex items-center justify-center hover:bg-white/20 transition-all hover:rotate-90 duration-200 flex-shrink-0"
          >
            <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
              <line x1="12" y1="5" x2="12" y2="19"/><line x1="5" y1="12" x2="19" y2="12"/>
            </svg>
          </button>
        </div>
          </motion.aside>
        </>
      )}
      </AnimatePresence>

      {/* ═══════════════════════════════════════
          MAIN CHAT AREA
      ═══════════════════════════════════════ */}
      <div className="relative z-10 flex flex-col flex-1 min-w-0 overflow-hidden">

        {/* Mobile + Desktop header */}
        <header className="relative z-30 flex items-center justify-between px-4 py-3 border-b border-white/[0.06]"
          style={{ background: 'rgba(20,10,40,0.95)', backdropFilter: 'blur(20px)' }}>
          <div className="flex items-center gap-2.5">
            {/* Hamburger / sidebar toggle */}
            <button
              onClick={() => setSidebarOpen(v => !v)}
              className="w-9 h-9 rounded-xl flex items-center justify-center transition-all hover:bg-white/10"
              style={{ background: sidebarOpen ? 'rgba(123,47,255,0.3)' : 'rgba(255,255,255,0.08)' }}
            >
              <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="white" strokeWidth="2.5" strokeLinecap="round">
                <line x1="3" y1="6" x2="21" y2="6"/>
                <line x1="3" y1="12" x2="21" y2="12"/>
                <line x1="3" y1="18" x2="21" y2="18"/>
              </svg>
            </button>
            <div className="relative w-9 h-9 rounded-xl flex items-center justify-center shadow-md flex-shrink-0"
              style={{ background: 'linear-gradient(135deg, #7B2FFF, #FFD700)' }}>
              <RobotLogo size={20} color="#FFD700" />
              <div className="absolute -top-1.5 -right-1.5 bg-yellow-400 text-purple-900 text-[7px] font-black px-1 py-0.5 rounded-full leading-none shadow">
                Hii!
              </div>
            </div>
            <div>
              <span className="font-extrabold text-[16px] text-white" style={{ fontFamily: 'Nunito, sans-serif' }}>Kapi</span>
              <div className="flex items-center gap-1.5">
                <span className={`w-1.5 h-1.5 rounded-full ${isOffline ? 'bg-red-400' : 'bg-yellow-400 animate-blink'}`} />
                <span className={`text-[10px] font-semibold ${isOffline ? 'text-red-400' : 'text-yellow-400/80'}`}>{isOffline ? 'Offline' : 'Online'}</span>
              </div>
            </div>
          </div>
          <div className="flex items-center gap-2">
            <button onClick={() => setTrackingOpen(true)} className="flex items-center gap-1.5 px-3 py-1.5 rounded-full border border-white/10 bg-white/10 text-[12px] font-medium text-white/80 hover:bg-white/20 transition-all">
              Track
            </button>
            <button onClick={() => setCartOpen(true)} className="relative flex items-center gap-1.5 px-3 py-1.5 rounded-full border border-white/10 bg-white/10 text-[12px] font-medium text-white/80 hover:bg-white/20 transition-all">
              Cart
              {cart.length > 0 && (
                <span className="absolute -top-1 -right-1 w-4 h-4 rounded-full text-purple-900 text-[9px] font-bold flex items-center justify-center"
                  style={{ background: '#FFD700' }}>
                  {cart.length}
                </span>
              )}
            </button>
            <button onClick={() => { setMessages([]); setCart([]); }} className="w-8 h-8 rounded-full border border-white/10 bg-white/10 text-white flex items-center justify-center hover:bg-white/20 hover:rotate-90 transition-all duration-200">
              <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                <line x1="12" y1="5" x2="12" y2="19"/><line x1="5" y1="12" x2="19" y2="12"/>
              </svg>
            </button>
          </div>
        </header>

        {/* ── Auto-fill notice toast ── */}
        <AnimatePresence>
          {autoFillNotice && (
            <motion.div
              className="absolute top-4 left-1/2 -translate-x-1/2 z-50 px-5 py-3 rounded-2xl text-sm font-semibold text-white shadow-xl flex items-center gap-2.5"
              style={{ background: 'linear-gradient(135deg, #2AB8A0, #1E9C87)', boxShadow: '0 8px 24px rgba(42,184,160,0.35)' }}
              initial={{ opacity: 0, y: -20, scale: 0.9 }}
              animate={{ opacity: 1, y: 0, scale: 1 }}
              exit={{ opacity: 0, y: -20, scale: 0.9 }}
              transition={{ type: 'spring', damping: 22, stiffness: 260 }}
            >
              <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round">
                <polyline points="20 6 9 17 4 12"/>
              </svg>
              {autoFillNotice}
            </motion.div>
          )}
        </AnimatePresence>

        {/* ── CHAT BODY ── */}
        <div className="flex-1 overflow-y-auto scrollbar-thin relative">
          {!hasStarted ? (
            /* WELCOME SCREEN */
            <div className="flex flex-col items-center justify-center min-h-full px-6 py-12">
              <div className="max-w-2xl w-full flex flex-col items-center">
                {/* Logo — Robot mascot */}
                <motion.div
                  className="relative w-28 h-28 rounded-[32px] flex items-center justify-center mb-8 animate-float"
                  style={{
                    background: 'linear-gradient(135deg, #7B2FFF 0%, #FFD700 100%)',
                    boxShadow: '0 20px 50px rgba(123,47,255,0.50), 0 4px 12px rgba(255,215,0,0.25)',
                  }}
                  initial={{ opacity: 0, scale: 0.6, rotate: -10 }}
                  animate={{ opacity: 1, scale: 1, rotate: 0 }}
                  transition={{ type: 'spring', damping: 18, stiffness: 200 }}
                >
                  <RobotLogo size={60} color="#FFD700" />
                  {/* Hii speech bubble */}
                  <motion.div
                    className="absolute -top-3 -right-3 bg-yellow-400 text-purple-900 text-[11px] font-black px-2.5 py-1 rounded-full shadow-lg leading-none"
                    initial={{ scale: 0, rotate: -15 }}
                    animate={{ scale: 1, rotate: 0 }}
                    transition={{ type: 'spring', delay: 0.5, damping: 14 }}
                  >
                    Hii! 👋
                  </motion.div>
                </motion.div>

                <motion.h1
                  className="text-[32px] xl:text-[40px] font-extrabold text-white text-center mb-4 leading-tight"
                  style={{ fontFamily: 'Nunito, sans-serif' }}
                  initial={{ opacity: 0, y: 16 }}
                  animate={{ opacity: 1, y: 0 }}
                  transition={{ delay: 0.1 }}
                >
                  ආයුබෝවන්! I&apos;m <span style={{ background: 'linear-gradient(135deg, #FFD700, #B57BFF)', WebkitBackgroundClip: 'text', WebkitTextFillColor: 'transparent', backgroundClip: 'text' }}>Kapi.</span>
                </motion.h1>

                <motion.p
                  className="text-[15px] text-white/55 text-center leading-relaxed max-w-md mb-10"
                  initial={{ opacity: 0, y: 12 }}
                  animate={{ opacity: 1, y: 0 }}
                  transition={{ delay: 0.18 }}
                >
                  Your AI shopping companion for Sri Lanka. Search products, quote delivery, place orders, or track shipments — in English, Sinhala, or Singlish.
                </motion.p>

                {/* Suggestion cards */}
                <div className="w-full grid grid-cols-1 sm:grid-cols-3 gap-3 mb-8">
                  {SUGGESTIONS.map((s, i) => (
                    <motion.button
                      key={i}
                      onClick={() => sendMessage(s.text)}
                      className="flex items-start gap-3 px-5 py-4 rounded-2xl border border-white/[0.10] bg-white/[0.06] text-left shadow-sm transition-all hover:bg-white/[0.12] hover:border-yellow-400/30 hover:shadow-md group"
                      style={{ backdropFilter: 'blur(10px)' }}
                      initial={{ opacity: 0, y: 14 }}
                      animate={{ opacity: 1, y: 0 }}
                      transition={{ delay: 0.25 + i * 0.07 }}
                      whileHover={{ y: -3 }}
                      whileTap={{ scale: 0.97 }}
                    >
                      <span className="text-[22px] flex-shrink-0">{s.icon}</span>
                      <span className="text-[13px] font-medium text-white/70 leading-snug group-hover:text-white">{s.text}</span>
                    </motion.button>
                  ))}
                </div>

                {/* Bottom quick actions */}
                <motion.div
                  className="flex items-center gap-3"
                  initial={{ opacity: 0 }}
                  animate={{ opacity: 1 }}
                  transition={{ delay: 0.5 }}
                >
                  <button
                    onClick={() => setTrackingOpen(true)}
                    className="flex items-center gap-2 px-5 py-2.5 rounded-full border border-yellow-400/25 bg-yellow-400/10 text-[13px] font-semibold text-yellow-400 hover:bg-yellow-400/20 transition-all"
                  >
                    <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                      <circle cx="12" cy="12" r="10"/><circle cx="12" cy="12" r="3"/>
                    </svg>
                    Track order
                  </button>
                  <button
                    onClick={() => { setCartOpen(false); setCheckoutOpen(true); }}
                    className="flex items-center gap-2 px-5 py-2.5 rounded-full border border-purple-400/25 bg-purple-400/10 text-[13px] font-semibold text-purple-300 hover:bg-purple-400/20 transition-all"
                  >
                    <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                      <path d="M6 2L3 6v14a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2V6l-3-4z"/><line x1="3" y1="6" x2="21" y2="6"/><path d="M16 10a4 4 0 0 1-8 0"/>
                    </svg>
                    Guest checkout
                  </button>
                </motion.div>
              </div>
            </div>
          ) : (
            /* CHAT MESSAGES */
            <div className="flex flex-col gap-2 p-5 xl:p-8 max-w-4xl mx-auto w-full pb-4">
              {messages.map((msg, i) => (
                <MessageBubble key={i} message={msg} onAddToCart={addToCart} />
              ))}
              {loading && (
                <div className="flex items-center gap-3 animate-[msgAppear_0.3s_ease_both]">
                  <div className="w-8 h-8 rounded-[11px] flex items-center justify-center font-bold text-[11px] text-purple-900 flex-shrink-0"
                    style={{ background: 'linear-gradient(135deg, #7B2FFF, #FFD700)' }}>
                    <RobotLogo size={18} color="#FFD700" />
                  </div>
                  <div className="flex items-center gap-1.5 px-4 py-3 rounded-[18px] bg-white/10 border border-white/10 shadow-sm" style={{ backdropFilter: 'blur(10px)' }}>
                    {[0, 1, 2].map(i => (
                      <div key={i} className={`w-1.5 h-1.5 rounded-full bg-yellow-400 ${i === 0 ? 'animate-typing-1' : i === 1 ? 'animate-typing-2' : 'animate-typing-3'}`} />
                    ))}
                  </div>
                </div>
              )}
              <div ref={bottomRef} />
            </div>
          )}
        </div>

        {/* ── INPUT AREA ── */}
        <div className="relative z-20 flex-shrink-0 border-t border-white/[0.06] px-4 xl:px-8 py-4"
          style={{ background: 'rgba(20,10,40,0.97)', backdropFilter: 'blur(20px)' }}>
          <div className="max-w-4xl mx-auto">
            {/* Input box */}
            <div className="rounded-2xl border border-white/[0.10] overflow-hidden shadow-sm" style={{ background: 'rgba(255,255,255,0.07)', backdropFilter: 'blur(12px)' }}>
              <div className="flex items-end gap-2 px-4 pt-3 pb-2.5 pr-3">
                <textarea
                  ref={textareaRef}
                  value={input}
                  onChange={e => setInput(e.target.value)}
                  onKeyDown={handleKeyDown}
                  placeholder="Message Kapi..."
                  rows={1}
                  className="flex-1 resize-none border-none outline-none bg-transparent text-[14px] text-white leading-relaxed max-h-[120px] overflow-y-auto placeholder:text-white/30"
                />
                <motion.button
                  onClick={() => sendMessage()}
                  disabled={!input.trim() || loading}
                  className={`w-10 h-10 rounded-full flex items-center justify-center flex-shrink-0 transition-all ${
                    input.trim() && !loading
                      ? 'text-purple-900'
                      : 'text-white/20'
                  }`}
                  style={input.trim() && !loading ? {
                    background: 'linear-gradient(135deg, #FFD700, #FFA500)',
                    boxShadow: '0 4px 14px rgba(255,215,0,0.40)'
                  } : { background: 'rgba(255,255,255,0.06)' }}
                  whileHover={input.trim() && !loading ? { scale: 1.05 } : {}}
                  whileTap={input.trim() && !loading ? { scale: 0.95 } : {}}
                >
                  <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                    <line x1="22" y1="2" x2="11" y2="13"/><polygon points="22 2 15 22 11 13 2 9 22 2"/>
                  </svg>
                </motion.button>
              </div>
              {/* Toolbar */}
              <div className="flex items-center gap-1 px-3 pb-2.5">
                {[
                  <path key="scan" d="M3 7V5a2 2 0 0 1 2-2h2M17 3h2a2 2 0 0 1 2 2v2M21 17v2a2 2 0 0 1-2 2h-2M7 21H5a2 2 0 0 1-2-2v-2"/>,
                  <><polyline key="t1" points="4 7 4 4 20 4 20 7"/><line key="t2" x1="9" y1="20" x2="15" y2="20"/><line key="t3" x1="12" y1="4" x2="12" y2="20"/></>,
                  <><path key="e1" d="M11 4H4a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2v-7"/><path key="e2" d="M18.5 2.5a2.121 2.121 0 0 1 3 3L12 15l-4 1 1-4 9.5-9.5z"/></>,
                  <path key="chat" d="M21 15a2 2 0 0 1-2 2H7l-4 4V5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2z"/>,
                ].map((icon, i) => (
                  <button key={i} className="w-8 h-8 rounded-lg flex items-center justify-center text-white/25 hover:bg-white/10 hover:text-white/60 transition-all">
                    <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">{icon}</svg>
                  </button>
                ))}
              </div>
            </div>
            <p className="text-center text-[11px] text-white/25 mt-2">
              Kapi can make mistakes. Verify important info before paying.
            </p>
          </div>
        </div>
      </div>

      {/* ═══ CART SIDEBAR ═══ */}
      <AnimatePresence>
        {cartOpen && (
          <>
            <motion.div
              className="fixed inset-0 bg-black/30 backdrop-blur-sm z-40"
              initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}
              onClick={() => setCartOpen(false)}
            />
            <motion.div
              className="fixed right-0 top-0 w-[320px] h-full flex flex-col border-l border-black/[0.06] shadow-2xl z-50"
              style={{ background: 'rgba(254,250,245,0.97)', backdropFilter: 'blur(24px)' }}
              initial={{ x: 360 }} animate={{ x: 0 }} exit={{ x: 360 }}
              transition={{ type: 'spring', damping: 28, stiffness: 220 }}
            >
              {/* Cart header */}
              <div className="flex items-center justify-between px-5 py-5 border-b border-black/[0.06]">
                <div className="flex items-center gap-2.5">
                  <div className="w-9 h-9 rounded-xl flex items-center justify-center"
                    style={{ background: 'linear-gradient(135deg, rgba(232,119,46,0.12), rgba(232,119,46,0.06))' }}>
                    <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="#E8772E" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                      <circle cx="9" cy="21" r="1"/><circle cx="20" cy="21" r="1"/>
                      <path d="M1 1h4l2.68 13.39a2 2 0 0 0 2 1.61h9.72a2 2 0 0 0 2-1.61L23 6H6"/>
                    </svg>
                  </div>
                  <div>
                    <h2 className="font-bold text-[15px] text-[#1A1A1A] leading-none" style={{ fontFamily: 'Nunito, sans-serif' }}>Shopping Cart</h2>
                    <p className="text-[11px] text-black/40 mt-0.5">{cart.length} item{cart.length !== 1 ? 's' : ''}</p>
                  </div>
                </div>
                <button onClick={() => setCartOpen(false)} className="w-8 h-8 rounded-xl flex items-center justify-center text-black/25 hover:text-black/70 hover:bg-black/[0.04] transition-all">
                  <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                    <line x1="18" y1="6" x2="6" y2="18"/><line x1="6" y1="6" x2="18" y2="18"/>
                  </svg>
                </button>
              </div>

              {/* Cart items */}
              <div className="flex-1 overflow-y-auto p-4 flex flex-col gap-2.5 scrollbar-thin">
                {cart.length === 0 ? (
                  <div className="flex flex-col items-center mt-16 text-center">
                    <div className="w-16 h-16 rounded-2xl flex items-center justify-center mb-4"
                      style={{ background: 'rgba(0,0,0,0.03)', border: '1.5px dashed rgba(0,0,0,0.1)' }}>
                      <svg width="26" height="26" viewBox="0 0 24 24" fill="none" stroke="rgba(0,0,0,0.2)" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round">
                        <circle cx="9" cy="21" r="1"/><circle cx="20" cy="21" r="1"/>
                        <path d="M1 1h4l2.68 13.39a2 2 0 0 0 2 1.61h9.72a2 2 0 0 0 2-1.61L23 6H6"/>
                      </svg>
                    </div>
                    <p className="text-[13px] font-semibold text-black/40">Your cart is empty</p>
                    <p className="text-[11px] text-black/25 mt-1">Ask Kapi to find products for you</p>
                  </div>
                ) : (
                  cart.map((item, i) => (
                    <motion.div
                      key={i}
                      className="flex items-center gap-3 p-3 rounded-2xl bg-white/90 border border-black/[0.05] shadow-sm"
                      initial={{ opacity: 0, x: 12 }} animate={{ opacity: 1, x: 0 }}
                      transition={{ delay: i * 0.05 }}
                    >
                      <div className="w-12 h-12 rounded-xl overflow-hidden flex-shrink-0 flex items-center justify-center text-[20px]"
                        style={{ background: 'linear-gradient(135deg, #FFF9F2, #FFF0E0)' }}>
                        {item.image
                          ? <img src={item.image} alt={item.name} className="w-full h-full object-cover" />
                          : '🛍️'}
                      </div>
                      <div className="flex-1 min-w-0">
                        <p className="text-[12px] font-semibold text-[#1A1A1A] truncate">{item.name}</p>
                        {item.category && <p className="text-[10px] text-black/35">{item.category}</p>}
                        <p className="text-[13px] font-bold text-[#E8772E] mt-0.5">Rs. {item.price?.toLocaleString()}</p>
                      </div>
                      <button
                        onClick={() => setCart(p => p.filter((_, j) => j !== i))}
                        className="w-7 h-7 rounded-lg flex items-center justify-center text-black/20 hover:text-red-400 hover:bg-red-50 transition-all flex-shrink-0"
                      >
                        <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                          <polyline points="3 6 5 6 21 6"/>
                          <path d="M19 6v14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V6m3 0V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2"/>
                        </svg>
                      </button>
                    </motion.div>
                  ))
                )}
              </div>

              {/* Cart footer */}
              {cart.length > 0 && (
                <div className="p-4 border-t border-black/[0.06]">
                  {/* Total */}
                  <div className="flex justify-between items-center mb-3 px-1">
                    <span className="text-[13px] text-black/50 font-medium">Total</span>
                    <span className="text-[20px] font-extrabold text-[#E8772E]" style={{ fontFamily: 'Nunito, sans-serif' }}>
                      Rs. {cartTotal.toLocaleString()}
                    </span>
                  </div>
                  <motion.button
                    onClick={() => {
                      setCartOpen(false);
                      setPaymentLink(null); setOrderNumber(null); setCheckoutLoading(false);
                      setCheckoutOpen(true);
                    }}
                    className="w-full py-3.5 rounded-2xl text-white font-bold text-[14px] flex items-center justify-center gap-2 transition-all"
                    style={{
                      background: 'linear-gradient(135deg, #2AB8A0 0%, #1E9C87 100%)',
                      boxShadow: '0 6px 20px rgba(42,184,160,0.35)',
                      fontFamily: 'Nunito, sans-serif'
                    }}
                    whileHover={{ y: -2, boxShadow: '0 8px 24px rgba(42,184,160,0.45)' }}
                    whileTap={{ scale: 0.97 }}
                  >
                    <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                      <rect x="1" y="4" width="22" height="16" rx="2" ry="2"/><line x1="1" y1="10" x2="23" y2="10"/>
                    </svg>
                    Proceed to Checkout
                  </motion.button>
                </div>
              )}
            </motion.div>
          </>
        )}
      </AnimatePresence>

      {/* ═══ CHECKOUT MODAL ═══ */}
      <AnimatePresence>
        {checkoutOpen && (
          <CheckoutModal
            cart={cart}
            onClose={() => setCheckoutOpen(false)}
            onConfirm={handleCheckout}
            paymentLink={paymentLink}
            orderNumber={orderNumber}
            isLoading={checkoutLoading}
          />
        )}
      </AnimatePresence>

      {/* ═══ TRACKING PANEL ═══ */}
      <AnimatePresence>
        {trackingOpen && (
          <TrackingPanel onClose={() => setTrackingOpen(false)} />
        )}
      </AnimatePresence>
    </div>
  );
}
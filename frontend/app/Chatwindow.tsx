'use client';
import { useState, useRef, useEffect, useCallback } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import MessageBubble from './Messagebubble';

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

const SUGGESTIONS = [
  { icon: '🎂', text: 'Birthday gift under Rs. 3,000' },
  { icon: '🍫', text: 'Premium chocolates to Colombo' },
  { icon: '💐', text: 'Flowers for anniversary' },
  { icon: '🎁', text: 'Corporate gift hampers' },
];

const BACKEND = process.env.NEXT_PUBLIC_BACKEND_URL || 'http://127.0.0.1:5000';

export default function ChatWindow() {
  const [messages, setMessages] = useState<Message[]>([
    {
      role: 'assistant',
      content: 'ආයුබෝවන්! 👋 මම Kapi — ඔයාගේ Kapruka shopping assistant. ඔයාට gifts, groceries, flowers, හෝ ඕනෑම දෙයක් order කරන්න help කරන්නම්! කොහොමද ඔයාට help කරන්නේ? 🛍️',
    },
  ]);
  const [input, setInput] = useState('');
  const [loading, setLoading] = useState(false);
  const [cart, setCart] = useState<Product[]>([]);
  const [cartOpen, setCartOpen] = useState(false);
  const [status, setStatus] = useState<'connected' | 'checking' | 'error'>('checking');
  const bottomRef = useRef<HTMLDivElement>(null);
  const textareaRef = useRef<HTMLTextAreaElement>(null);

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

  const parseProducts = (content: string): Product[] => {
    try {
      const m = content.match(/```json\n([\s\S]*?)\n```/);
      if (m) {
        const d = JSON.parse(m[1]);
        return Array.isArray(d) ? d : d.products || [];
      }
    } catch { /* ignore */ }
    return [];
  };

  const sendMessage = useCallback(
    async (text?: string) => {
      const userText = text || input.trim();
      if (!userText || loading) return;
      setInput('');

      const userMsg: Message = { role: 'user', content: userText };
      setMessages((prev) => [...prev, userMsg]);
      setLoading(true);

      try {
        const apiMsgs = [...messages, userMsg].map((m) => ({
          role: m.role,
          content: m.content,
        }));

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

        setMessages((prev) => [
          ...prev,
          {
            role: 'assistant',
            content: clean,
            products: products.length > 0 ? products : undefined,
            toolCalls: data.tool_calls || [],
            isError: data.had_error || false,
          },
        ]);
        setStatus('connected');
      } catch (err: unknown) {
        const msg = err instanceof Error ? err.message : 'Unknown error';
        const isNet = msg.includes('Failed to fetch') || msg.includes('abort');
        setMessages((prev) => [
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
    },
    [input, loading, messages],
  );

  const handleKeyDown = (e: React.KeyboardEvent) => {
    if (e.key === 'Enter' && !e.shiftKey) {
      e.preventDefault();
      sendMessage();
    }
  };

  const addToCart = (product: Product) => {
    setCart((p) => [...p, product]);
    setCartOpen(true);
  };

  const cartTotal = cart.reduce((s, p) => s + (p.price || 0), 0);

  const statusLabel =
    status === 'connected' ? 'Online' : status === 'checking' ? 'Connecting' : 'Offline';
  const statusClass =
    status === 'connected' ? 'online' : status === 'checking' ? 'checking' : 'offline';

  return (
    <div className="app-root">
      <div className="grid-overlay" />

      <div className="app-main">
        {/* ═══ HEADER ═══ */}
        <header className="header-frame">
          <div className="header-left">
            <div className="header-logo">
              K
              <div className={`header-status-dot ${statusClass}`} />
            </div>
            <div className="header-info">
              <h1>
                Kapi
                <svg width="13" height="13" viewBox="0 0 24 24" fill="#FFBF4A" stroke="none">
                  <path d="M12 2L14.09 8.26L21 9.27L16 14.14L17.18 21.02L12 17.77L6.82 21.02L8 14.14L3 9.27L9.91 8.26L12 2Z" />
                </svg>
              </h1>
              <p>Kapruka AI Shopping Assistant</p>
            </div>
          </div>

          <div className="header-right">
            <div className={`status-badge ${statusClass}`}>
              <div className="status-badge-dot" />
              {statusLabel}
            </div>

            <a
              href="https://github.com/kapruka/mcp"
              target="_blank"
              rel="noopener noreferrer"
              className="github-btn"
              title="View Kapruka MCP GitHub"
            >
              <svg width="18" height="18" viewBox="0 0 24 24" fill="currentColor">
                <path d="M12 0c-6.626 0-12 5.373-12 12 0 5.302 3.438 9.8 8.207 11.387.599.111.793-.261.793-.577v-2.234c-3.338.726-4.033-1.416-4.033-1.416-.546-1.387-1.333-1.756-1.333-1.756-1.089-.745.083-.729.083-.729 1.205.084 1.839 1.237 1.839 1.237 1.07 1.834 2.807 1.304 3.492.997.107-.775.418-1.305.762-1.604-2.665-.305-5.467-1.334-5.467-5.931 0-1.311.469-2.381 1.236-3.221-.124-.303-.535-1.524.117-3.176 0 0 1.008-.322 3.301 1.23.957-.266 1.983-.399 3.003-.404 1.02.005 2.047.138 3.006.404 2.291-1.552 3.297-1.23 3.297-1.23.653 1.653.242 2.874.118 3.176.77.84 1.235 1.911 1.235 3.221 0 4.609-2.807 5.624-5.479 5.921.43.372.823 1.102.823 2.222v3.293c0 .319.192.694.801.576 4.765-1.589 8.199-6.086 8.199-11.386 0-6.627-5.373-12-12-12z" />
              </svg>
            </a>

            <button className="cart-btn" onClick={() => setCartOpen(!cartOpen)}>
              <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
                <circle cx="9" cy="21" r="1" />
                <circle cx="20" cy="21" r="1" />
                <path d="M1 1h4l2.68 13.39a2 2 0 0 0 2 1.61h9.72a2 2 0 0 0 2-1.61L23 6H6" />
              </svg>
              {cart.length > 0 && <span className="cart-badge">{cart.length}</span>}
            </button>
          </div>
        </header>

        {/* ═══ MESSAGES ═══ */}
        <div className="messages-frame">
          {messages.map((msg, i) => (
            <MessageBubble key={i} message={msg} onAddToCart={addToCart} />
          ))}

          {loading && (
            <div className="typing-row">
              <div className="typing-inner">
                <div className="msg-avatar normal">K</div>
                <div className="typing-dots">
                  <div className="typing-dot" />
                  <div className="typing-dot" />
                  <div className="typing-dot" />
                </div>
              </div>
            </div>
          )}

          <div ref={bottomRef} />
        </div>

        {/* ═══ SUGGESTIONS ═══ */}
        {messages.length === 1 && (
          <div className="suggestions-frame">
            {SUGGESTIONS.map((s, i) => (
              <button
                key={i}
                className="suggestion-pill"
                onClick={() => sendMessage(`${s.icon} ${s.text}`)}
              >
                <span className="pill-icon">{s.icon}</span>
                <span>{s.text}</span>
              </button>
            ))}
          </div>
        )}

        {/* ═══ INPUT ═══ */}
        <div className="input-frame">
          <div className="input-row">
            <textarea
              ref={textareaRef}
              value={input}
              onChange={(e) => setInput(e.target.value)}
              onKeyDown={handleKeyDown}
              placeholder="Message Kapi... (Sinhala, English, Singlish OK!)"
              rows={1}
              className="input-box"
            />
            <button
              onClick={() => sendMessage()}
              disabled={!input.trim() || loading}
              className={`send-btn ${input.trim() && !loading ? 'active' : 'inactive'}`}
            >
              <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                <line x1="22" y1="2" x2="11" y2="13" />
                <polygon points="22 2 15 22 11 13 2 9 22 2" />
              </svg>
            </button>
          </div>
          <p className="input-footer">
            Powered by{' '}
            <a
              href="https://github.com/kapruka/mcp"
              target="_blank"
              rel="noopener noreferrer"
              style={{ color: 'inherit', textDecoration: 'underline' }}
            >
              Kapruka MCP
            </a>{' '}
            × Gemini AI
          </p>
        </div>
      </div>

      {/* ═══ CART SIDEBAR ═══ */}
      <AnimatePresence>
        {cartOpen && (
          <>
            <motion.div
              className="cart-overlay"
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              onClick={() => setCartOpen(false)}
            />
            <motion.div
              className="cart-sidebar"
              initial={{ x: 340 }}
              animate={{ x: 0 }}
              exit={{ x: 340 }}
              transition={{ type: 'spring', damping: 28, stiffness: 220 }}
            >
              <div className="cart-header">
                <h2>
                  <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="#F5A623" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                    <circle cx="9" cy="21" r="1" />
                    <circle cx="20" cy="21" r="1" />
                    <path d="M1 1h4l2.68 13.39a2 2 0 0 0 2 1.61h9.72a2 2 0 0 0 2-1.61L23 6H6" />
                  </svg>
                  Cart
                  <span className="cart-count">{cart.length}</span>
                </h2>
                <button className="cart-close" onClick={() => setCartOpen(false)}>
                  <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                    <line x1="18" y1="6" x2="6" y2="18" />
                    <line x1="6" y1="6" x2="18" y2="18" />
                  </svg>
                </button>
              </div>

              <div className="cart-items">
                {cart.length === 0 ? (
                  <div className="cart-empty">
                    <div className="cart-empty-icon">
                      <svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="rgba(255,255,255,0.20)" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round">
                        <circle cx="9" cy="21" r="1" />
                        <circle cx="20" cy="21" r="1" />
                        <path d="M1 1h4l2.68 13.39a2 2 0 0 0 2 1.61h9.72a2 2 0 0 0 2-1.61L23 6H6" />
                      </svg>
                    </div>
                    <p>Your cart is empty</p>
                    <p className="sub">Browse products to get started</p>
                  </div>
                ) : (
                  cart.map((item, i) => (
                    <motion.div
                      key={i}
                      className="cart-item"
                      initial={{ opacity: 0, y: 6 }}
                      animate={{ opacity: 1, y: 0 }}
                      transition={{ delay: i * 0.04 }}
                    >
                      <div className="cart-item-img">
                        {item.image ? (
                          <img src={item.image} alt={item.name} />
                        ) : (
                          '🛍️'
                        )}
                      </div>
                      <div className="cart-item-info">
                        <div className="name">{item.name}</div>
                        <div className="price">Rs. {item.price?.toLocaleString()}</div>
                      </div>
                      <button
                        className="cart-item-remove"
                        onClick={() => setCart((p) => p.filter((_, j) => j !== i))}
                      >
                        <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                          <polyline points="3 6 5 6 21 6" />
                          <path d="M19 6v14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V6m3 0V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2" />
                        </svg>
                      </button>
                    </motion.div>
                  ))
                )}
              </div>

              {cart.length > 0 && (
                <div className="cart-footer">
                  <div className="cart-total">
                    <span className="label">Total</span>
                    <span className="value">Rs. {cartTotal.toLocaleString()}</span>
                  </div>
                  <button
                    className="checkout-btn"
                    onClick={() =>
                      sendMessage(
                        `I want to checkout these ${cart.length} items totaling Rs. ${cartTotal}. Please help me with delivery and payment.`,
                      )
                    }
                  >
                    <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                      <rect x="1" y="4" width="22" height="16" rx="2" ry="2" />
                      <line x1="1" y1="10" x2="23" y2="10" />
                    </svg>
                    Proceed to Checkout
                  </button>
                </div>
              )}
            </motion.div>
          </>
        )}
      </AnimatePresence>
    </div>
  );
}
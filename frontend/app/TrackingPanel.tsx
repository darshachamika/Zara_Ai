'use client';
import React, { useState } from 'react';
import { motion, AnimatePresence } from 'framer-motion';

interface TrackStep {
  label: string;
  icon: React.ReactNode;
  desc: string;
  shortLabel: string;
}
interface Props { onClose: () => void; initialOrderNumber?: string; }

const BACKEND = process.env.NEXT_PUBLIC_BACKEND_URL || 'http://127.0.0.1:5000';

// Daraz-style tracking steps with rich SVG icons
const TRACK_STEPS: TrackStep[] = [
  {
    shortLabel: 'Placed',
    label: 'Order Placed',
    icon: (
      <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
        <path d="M6 2L3 6v14a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2V6l-3-4z"/>
        <line x1="3" y1="6" x2="21" y2="6"/>
        <path d="M16 10a4 4 0 0 1-8 0"/>
      </svg>
    ),
    desc: 'Your order has been received and is being processed',
  },
  {
    shortLabel: 'Confirmed',
    label: 'Order Confirmed',
    icon: (
      <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
        <path d="M22 11.08V12a10 10 0 1 1-5.93-9.14"/>
        <polyline points="22 4 12 14.01 9 11.01"/>
      </svg>
    ),
    desc: 'Kapruka has confirmed your order',
  },
  {
    shortLabel: 'Preparing',
    label: 'Processing & Packing',
    icon: (
      <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
        <path d="M21 16V8a2 2 0 0 0-1-1.73l-7-4a2 2 0 0 0-2 0l-7 4A2 2 0 0 0 3 8v8a2 2 0 0 0 1 1.73l7 4a2 2 0 0 0 2 0l7-4A2 2 0 0 0 21 16z"/>
        <polyline points="3.27 6.96 12 12.01 20.73 6.96"/>
        <line x1="12" y1="22.08" x2="12" y2="12"/>
      </svg>
    ),
    desc: 'Your item is being carefully packed and prepared for dispatch',
  },
  {
    shortLabel: 'Dispatched',
    label: 'Dispatched',
    icon: (
      <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
        <rect x="1" y="3" width="15" height="13"/>
        <polygon points="16 8 20 8 23 11 23 16 16 16 16 8"/>
        <circle cx="5.5" cy="18.5" r="2.5"/>
        <circle cx="18.5" cy="18.5" r="2.5"/>
      </svg>
    ),
    desc: 'Package has left our warehouse and is on its way',
  },
  {
    shortLabel: 'Delivery',
    label: 'Out for Delivery',
    icon: (
      <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
        <path d="M21 10c0 7-9 13-9 13s-9-6-9-13a9 9 0 0 1 18 0z"/>
        <circle cx="12" cy="10" r="3"/>
      </svg>
    ),
    desc: 'Our delivery agent is on the way to your address',
  },
  {
    shortLabel: 'Delivered',
    label: 'Delivered',
    icon: (
      <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
        <circle cx="12" cy="12" r="10"/>
        <polyline points="12 6 12 12 16 14"/>
      </svg>
    ),
    desc: 'Package successfully delivered — enjoy your purchase! 🎉',
  },
];

function parseStatusToStep(raw: string): number {
  const s = raw.toLowerCase();
  if (s.includes('deliver') && (s.includes('out') || s.includes('way'))) return 4;
  if (s.includes('deliver') && !s.includes('out')) return 5;
  if (s.includes('dispatch') || s.includes('ship')) return 3;
  if (s.includes('pack') || s.includes('process') || s.includes('prepar')) return 2;
  if (s.includes('confirm') || s.includes('accept') || s.includes('approv')) return 1;
  return 0;
}

function parseTrackResponse(text: string) {
  const statusMatch = text.match(/status[:\s]+([^\n.]+)/i);
  const deliveryMatch =
    text.match(/estimat[^\n]*?(\d{1,2}[\/\-]\d{1,2}[\/\-]\d{2,4}|[A-Z][a-z]+\s+\d{1,2}(?:,?\s+\d{4})?)/i) ||
    text.match(/(deliver[^\n]*?\d+[^\n]*)/i);
  const orderStatus = statusMatch ? statusMatch[1].trim() : 'Order Placed';
  const currentStep = parseStatusToStep(orderStatus);
  return { currentStep, orderStatus, estimatedDelivery: deliveryMatch?.[1], rawText: text };
}

// Progress bar step labels for the top tracker
function ProgressBar({ step, total }: { step: number; total: number }) {
  const pct = Math.round((step / (total - 1)) * 100);
  return (
    <div className="px-6 py-5 border-b border-black/[0.06]" style={{ background: 'linear-gradient(180deg, rgba(140,82,255,0.04) 0%, transparent 100%)' }}>
      <div className="flex items-center justify-between mb-2">
        <span className="text-[11px] font-bold uppercase tracking-[0.08em] text-[#8C52FF]">Delivery Progress</span>
        <span className="text-[11px] font-bold text-[#8C52FF]">{pct}%</span>
      </div>
      <div className="relative h-2 rounded-full overflow-hidden bg-black/[0.05]">
        <motion.div
          className="absolute left-0 top-0 h-full rounded-full"
          style={{ background: 'linear-gradient(90deg, #8C52FF, #2AB8A0)' }}
          initial={{ width: 0 }}
          animate={{ width: `${pct}%` }}
          transition={{ duration: 0.8, ease: [0.22, 1, 0.36, 1] }}
        />
      </div>
      {/* Step dots */}
      <div className="flex items-center justify-between mt-2.5">
        {TRACK_STEPS.map((s, i) => (
          <div key={i} className="flex flex-col items-center gap-1" style={{ flex: 1 }}>
            <div className={`w-2 h-2 rounded-full transition-all duration-300 ${
              i < step ? 'bg-[#2AB8A0]'
              : i === step ? 'bg-[#8C52FF] scale-125'
              : 'bg-black/10'
            }`} />
          </div>
        ))}
      </div>
      {/* Step labels - only first and last */}
      <div className="flex justify-between mt-1">
        <span className="text-[9px] font-semibold text-black/35">Placed</span>
        <span className="text-[9px] font-semibold text-black/35">Delivered</span>
      </div>
    </div>
  );
}

export default function TrackingPanel({ onClose, initialOrderNumber = '' }: Props) {
  const [orderNum, setOrderNum] = useState(initialOrderNumber);
  const [loading, setLoading] = useState(false);
  const [result, setResult] = useState<ReturnType<typeof parseTrackResponse> | null>(null);
  const [error, setError] = useState('');

  const trackOrder = async () => {
    const num = orderNum.trim();
    if (!num) { setError('Please enter an order number'); return; }
    setError(''); setLoading(true); setResult(null);
    try {
      const res = await fetch(`${BACKEND}/api/chat`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ messages: [{ role: 'user', content: `Track my order number ${num}` }] }),
      });
      if (!res.ok) throw new Error('Server error');
      const data = await res.json();
      setResult(parseTrackResponse(data.reply || ''));
    } catch {
      setError('Could not reach server. Please check your connection.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <AnimatePresence>
      {/* Overlay */}
      <motion.div
        key="tracking-overlay"
        className="fixed inset-0 bg-black/50 z-[60]"
        style={{ backdropFilter: 'blur(8px)' }}
        initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}
        onClick={onClose}
      />

      {/* Panel — slides in from right on desktop, bottom sheet on mobile */}
      <motion.div
        key="tracking-panel"
        className="fixed right-0 top-0 bottom-0 w-full sm:w-[480px] flex flex-col overflow-hidden z-[70]"
        style={{
          background: 'rgba(254,250,245,0.98)',
          backdropFilter: 'blur(30px)',
          boxShadow: '-20px 0 60px rgba(0,0,0,0.15)',
        }}
        initial={{ x: '100%' }}
        animate={{ x: 0 }}
        exit={{ x: '100%' }}
        transition={{ type: 'spring', damping: 30, stiffness: 260 }}
      >
        {/* ── Header ── */}
        <div className="flex items-center gap-3.5 px-5 py-5 border-b border-black/[0.06] flex-shrink-0">
          <div
            className="w-11 h-11 rounded-[14px] flex items-center justify-center flex-shrink-0"
            style={{
              background: 'linear-gradient(135deg, #8C52FF 0%, #B57BFF 100%)',
              boxShadow: '0 6px 18px rgba(140,82,255,0.35)',
            }}
          >
            <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="white" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
              <rect x="1" y="3" width="15" height="13"/>
              <polygon points="16 8 20 8 23 11 23 16 16 16 16 8"/>
              <circle cx="5.5" cy="18.5" r="2.5"/>
              <circle cx="18.5" cy="18.5" r="2.5"/>
            </svg>
          </div>
          <div className="flex-1">
            <h2 className="font-extrabold text-[18px] text-[#1A1A1A] leading-none" style={{ fontFamily: 'Nunito, sans-serif' }}>Track Order</h2>
            <p className="text-[12px] text-black/40 mt-0.5">Real-time Kapruka delivery updates</p>
          </div>
          <button
            onClick={onClose}
            className="w-9 h-9 rounded-xl bg-black/[0.05] text-black/35 flex items-center justify-center hover:bg-black/[0.09] hover:text-[#333] transition-all"
          >
            <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
              <line x1="18" y1="6" x2="6" y2="18"/><line x1="6" y1="6" x2="18" y2="18"/>
            </svg>
          </button>
        </div>

        {/* ── Search ── */}
        <div className="px-5 pt-5 pb-3 flex-shrink-0">
          <div className="flex gap-2.5">
            <div
              className="flex-1 flex items-center gap-2.5 px-4 py-3 rounded-2xl border bg-white/90 transition-all"
              style={{ borderColor: 'rgba(0,0,0,0.09)' }}
            >
              <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="rgba(0,0,0,0.3)" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                <circle cx="11" cy="11" r="8"/><line x1="21" y1="21" x2="16.65" y2="16.65"/>
              </svg>
              <input
                className="flex-1 border-none outline-none bg-transparent text-[14px] text-[#1A1A1A] placeholder:text-black/30"
                placeholder="Enter order number e.g. KP123456"
                value={orderNum}
                onChange={e => { setOrderNum(e.target.value); setError(''); }}
                onKeyDown={e => e.key === 'Enter' && trackOrder()}
              />
              {orderNum && (
                <button onClick={() => setOrderNum('')} className="text-black/25 hover:text-black/50 transition-all">
                  <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                    <line x1="18" y1="6" x2="6" y2="18"/><line x1="6" y1="6" x2="18" y2="18"/>
                  </svg>
                </button>
              )}
            </div>
            <motion.button
              onClick={trackOrder}
              disabled={loading || !orderNum.trim()}
              className="px-5 py-3 rounded-2xl border-none text-white text-[13px] font-bold flex items-center justify-center gap-2 min-w-[80px] transition-all disabled:opacity-60 disabled:cursor-not-allowed"
              style={{
                background: 'linear-gradient(135deg, #8C52FF 0%, #B57BFF 100%)',
                boxShadow: '0 4px 14px rgba(140,82,255,0.30)',
              }}
              whileHover={!loading ? { y: -1 } : {}}
              whileTap={!loading ? { scale: 0.95 } : {}}
            >
              {loading
                ? <div className="w-4 h-4 border-2 border-white/30 border-t-white rounded-full animate-spin-smooth" />
                : (
                  <>
                    <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                      <circle cx="11" cy="11" r="8"/><line x1="21" y1="21" x2="16.65" y2="16.65"/>
                    </svg>
                    Track
                  </>
                )}
            </motion.button>
          </div>
          {error && (
            <p className="mt-2 text-[12px] text-[#FF6B8A] font-medium flex items-center gap-1.5">
              <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="#FF6B8A" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                <circle cx="12" cy="12" r="10"/><line x1="12" y1="8" x2="12" y2="12"/><line x1="12" y1="16" x2="12.01" y2="16"/>
              </svg>
              {error}
            </p>
          )}
        </div>

        {/* ── Results ── */}
        <div className="flex-1 overflow-y-auto scrollbar-thin">
          <AnimatePresence>
            {result ? (
              <motion.div
                initial={{ opacity: 0 }}
                animate={{ opacity: 1 }}
                exit={{ opacity: 0 }}
                transition={{ duration: 0.25 }}
              >
                {/* Progress bar */}
                <ProgressBar step={result.currentStep} total={TRACK_STEPS.length} />

                {/* Status info */}
                <div className="px-5 py-4">
                  {/* Order number badge */}
                  <div className="flex items-center gap-2 mb-4">
                    <div className="flex items-center gap-2 px-3.5 py-1.5 rounded-full text-[12px] font-semibold"
                      style={{ background: 'rgba(42,184,160,0.08)', border: '1px solid rgba(42,184,160,0.20)', color: '#1A8A78' }}>
                      <span className="w-2 h-2 rounded-full bg-[#2AB8A0] animate-blink flex-shrink-0" />
                      <span>{result.orderStatus}</span>
                    </div>
                    {result.estimatedDelivery && (
                      <div className="flex items-center gap-1.5 px-3 py-1.5 rounded-full text-[11px] font-medium"
                        style={{ background: 'rgba(232,119,46,0.07)', border: '1px solid rgba(232,119,46,0.15)', color: '#C45D18' }}>
                        <svg width="11" height="11" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                          <rect x="3" y="4" width="18" height="18" rx="2"/><line x1="16" y1="2" x2="16" y2="6"/><line x1="8" y1="2" x2="8" y2="6"/><line x1="3" y1="10" x2="21" y2="10"/>
                        </svg>
                        Est. {result.estimatedDelivery}
                      </div>
                    )}
                  </div>

                  {/* Daraz-style vertical timeline */}
                  <div className="relative flex flex-col">
                    {/* Vertical line */}
                    <div className="absolute left-[19px] top-5 bottom-5 w-0.5 rounded-full bg-black/[0.06]" />
                    
                    {TRACK_STEPS.map((step, i) => {
                      const isDone = i < result.currentStep;
                      const isActive = i === result.currentStep;
                      const isFuture = i > result.currentStep;

                      return (
                        <motion.div
                          key={i}
                          className="relative flex items-start gap-4 pb-6 last:pb-0"
                          initial={{ opacity: 0, x: -12 }}
                          animate={{ opacity: 1, x: 0 }}
                          transition={{ delay: i * 0.08 }}
                        >
                          {/* Connector line fill */}
                          {isDone && i < TRACK_STEPS.length - 1 && (
                            <motion.div
                              className="absolute left-[19px] top-5 w-0.5 rounded-full"
                              style={{
                                background: 'linear-gradient(180deg, #2AB8A0, #8C52FF)',
                                height: 'calc(100% - 20px)',
                                transformOrigin: 'top',
                              }}
                              initial={{ scaleY: 0 }}
                              animate={{ scaleY: 1 }}
                              transition={{ duration: 0.5, delay: i * 0.1 + 0.2 }}
                            />
                          )}

                          {/* Circle icon */}
                          <div className={`relative w-10 h-10 rounded-full flex items-center justify-center flex-shrink-0 transition-all ${
                            isDone
                              ? 'text-white'
                              : isActive
                              ? 'text-white'
                              : 'text-black/20'
                          }`}
                          style={{
                            background: isDone
                              ? 'linear-gradient(135deg, #2AB8A0, #1E9C87)'
                              : isActive
                              ? 'linear-gradient(135deg, #E8772E, #F5A44A)'
                              : 'rgba(0,0,0,0.04)',
                            border: isFuture ? '1.5px dashed rgba(0,0,0,0.10)' : 'none',
                            boxShadow: isDone
                              ? '0 4px 12px rgba(42,184,160,0.30)'
                              : isActive
                              ? '0 4px 14px rgba(232,119,46,0.40)'
                              : 'none',
                          }}>
                            {isDone ? (
                              <motion.div
                                initial={{ scale: 0 }}
                                animate={{ scale: 1 }}
                                transition={{ type: 'spring', delay: i * 0.08 + 0.1 }}
                              >
                                <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="white" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round">
                                  <polyline points="20 6 9 17 4 12"/>
                                </svg>
                              </motion.div>
                            ) : isActive ? (
                              <div className="text-white">{step.icon}</div>
                            ) : (
                              <div className="text-black/20">{step.icon}</div>
                            )}

                            {/* Active pulse ring */}
                            {isActive && (
                              <>
                                <div className="absolute inset-0 rounded-full animate-pulse-ring" style={{ background: 'rgba(232,119,46,0.3)' }} />
                                <div className="absolute inset-0 rounded-full animate-pulse-ring" style={{ background: 'rgba(232,119,46,0.15)', animationDelay: '0.5s' }} />
                              </>
                            )}
                          </div>

                          {/* Text content */}
                          <div className={`flex-1 pt-1 transition-all ${isFuture ? 'opacity-35' : ''}`}>
                            <div className="flex items-center gap-2 flex-wrap">
                              <span className={`text-[14px] font-bold leading-none ${
                                isDone ? 'text-[#1A1A1A]'
                                : isActive ? 'text-[#1A1A1A]'
                                : 'text-black/30'
                              }`}>
                                {step.label}
                              </span>
                              {isActive && (
                                <motion.span
                                  className="text-[10px] font-bold px-2.5 py-0.5 rounded-full"
                                  style={{
                                    background: 'rgba(232,119,46,0.12)',
                                    border: '1px solid rgba(232,119,46,0.25)',
                                    color: '#C45D18',
                                  }}
                                  initial={{ scale: 0, opacity: 0 }}
                                  animate={{ scale: 1, opacity: 1 }}
                                  transition={{ type: 'spring', delay: 0.4 }}
                                >
                                  ● CURRENT
                                </motion.span>
                              )}
                              {isDone && (
                                <span className="text-[10px] font-semibold text-[#2AB8A0]">✓ Done</span>
                              )}
                            </div>
                            <p className={`text-[12px] mt-1 leading-relaxed ${
                              isActive ? 'text-[rgba(200,90,30,0.8)]'
                              : isDone ? 'text-black/45'
                              : 'text-black/25'
                            }`}>
                              {step.desc}
                            </p>
                          </div>
                        </motion.div>
                      );
                    })}
                  </div>
                </div>

                {/* Divider */}
                <div className="mx-5 border-t border-black/[0.06]" />

                {/* Zara says */}
                <div className="mx-5 my-4 rounded-2xl px-4 py-3.5"
                  style={{ background: 'rgba(140,82,255,0.04)', border: '1px solid rgba(140,82,255,0.12)' }}>
                  <div className="flex items-center gap-2 mb-2">
                    <div className="w-5 h-5 rounded-md flex items-center justify-center text-[9px] font-bold text-white"
                      style={{ background: 'linear-gradient(135deg, #7B2FFF, #FFD700)' }}>Z</div>
                    <span className="text-[11px] font-bold uppercase tracking-[0.06em] text-[#8C52FF]">Zara&apos;s Update</span>
                  </div>
                  <p className="text-[12px] text-black/55 leading-relaxed">{result.rawText}</p>
                </div>

                {/* Action buttons */}
                <div className="px-5 pb-6 flex gap-2.5">
                  <button
                    onClick={() => { setResult(null); setOrderNum(''); }}
                    className="flex-1 py-3 rounded-2xl text-[13px] font-semibold text-[#444] transition-all hover:bg-black/[0.04]"
                    style={{ border: '1.5px solid rgba(0,0,0,0.09)' }}
                  >
                    Track Another
                  </button>
                  <button
                    onClick={trackOrder}
                    className="flex-1 py-3 rounded-2xl text-[13px] font-bold text-white flex items-center justify-center gap-2 transition-all"
                    style={{
                      background: 'linear-gradient(135deg, #8C52FF, #B57BFF)',
                      boxShadow: '0 4px 14px rgba(140,82,255,0.30)',
                    }}
                  >
                    <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round">
                      <polyline points="23 4 23 10 17 10"/><polyline points="1 20 1 14 7 14"/>
                      <path d="M3.51 9a9 9 0 0 1 14.85-3.36L23 10M1 14l4.64 4.36A9 9 0 0 0 20.49 15"/>
                    </svg>
                    Refresh
                  </button>
                </div>
              </motion.div>
            ) : !loading ? (
              /* Empty state */
              <motion.div
                className="flex flex-col items-center justify-center gap-5 py-16 px-8 text-center"
                initial={{ opacity: 0, y: 12 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ duration: 0.3 }}
              >
                {/* Animated delivery truck illustration */}
                <div className="relative w-28 h-28 flex items-center justify-center animate-float">
                  <div className="absolute inset-0 rounded-full opacity-20"
                    style={{ background: 'radial-gradient(circle, rgba(140,82,255,0.4), transparent 70%)' }} />
                  <div className="w-20 h-20 rounded-[24px] flex items-center justify-center"
                    style={{ background: 'linear-gradient(135deg, rgba(140,82,255,0.12), rgba(140,82,255,0.06))' }}>
                    <svg width="40" height="40" viewBox="0 0 24 24" fill="none" stroke="#8C52FF" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round">
                      <rect x="1" y="3" width="15" height="13"/>
                      <polygon points="16 8 20 8 23 11 23 16 16 16 16 8"/>
                      <circle cx="5.5" cy="18.5" r="2.5"/>
                      <circle cx="18.5" cy="18.5" r="2.5"/>
                    </svg>
                  </div>
                </div>

                <div>
                  <h3 className="font-bold text-[17px] text-[#1A1A1A] mb-2" style={{ fontFamily: 'Nunito, sans-serif' }}>
                    Track Your Order
                  </h3>
                  <p className="text-[13px] text-black/40 leading-relaxed max-w-[260px]">
                    Enter your Kapruka order number above to see live delivery status with step-by-step tracking
                  </p>
                </div>

                {/* Sample steps preview */}
                <div className="w-full max-w-[280px] flex flex-col gap-2 mt-2">
                  {TRACK_STEPS.slice(0, 3).map((s, i) => (
                    <div key={i} className="flex items-center gap-3 px-3.5 py-2.5 rounded-xl skeleton">
                      <div className="w-8 h-8 rounded-full bg-black/[0.04] flex-shrink-0" />
                      <div className="flex-1">
                        <div className="h-2.5 rounded-full bg-black/[0.04] w-3/4 mb-1.5" />
                        <div className="h-2 rounded-full bg-black/[0.03] w-1/2" />
                      </div>
                    </div>
                  ))}
                </div>
              </motion.div>
            ) : (
              /* Loading state */
              <div className="flex flex-col items-center justify-center gap-4 py-16 px-8 text-center">
                <div className="relative">
                  <div className="w-16 h-16 rounded-full border-[3px] border-[rgba(140,82,255,0.12)] border-t-[#8C52FF] animate-spin-smooth" />
                  <div className="absolute inset-0 flex items-center justify-center">
                    <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="#8C52FF" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                      <circle cx="12" cy="12" r="10"/><circle cx="12" cy="12" r="3"/>
                    </svg>
                  </div>
                </div>
                <div>
                  <p className="text-[15px] font-bold text-[#1A1A1A]" style={{ fontFamily: 'Nunito, sans-serif' }}>Tracking your order…</p>
                  <p className="text-[12px] text-black/40 mt-1">Connecting to Kapruka servers</p>
                </div>
              </div>
            )}
          </AnimatePresence>
        </div>
      </motion.div>
    </AnimatePresence>
  );
}

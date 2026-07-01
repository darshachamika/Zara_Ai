'use client';
import { useState, useEffect } from 'react';
import { motion, AnimatePresence } from 'framer-motion';

interface Product { id?: string; name: string; price: number; image?: string; category?: string; url?: string; }

interface Props {
  cart: Product[];
  onClose: () => void;
  onConfirm: (details: DeliveryDetails) => void;
  paymentLink: string | null;
  orderNumber: string | null;
  isLoading: boolean;
}

export interface DeliveryDetails {
  name: string; phone: string; email: string; city: string; address: string; date: string;
}

const SRI_LANKA_CITIES = [
  'Colombo','Kandy','Galle','Negombo','Jaffna','Trincomalee','Batticaloa',
  'Anuradhapura','Polonnaruwa','Ratnapura','Kurunegala','Matara','Hambantota',
  'Puttalam','Vavuniya','Badulla','Nuwara Eliya','Kegalle','Kalutara','Gampaha',
  'Matale','Ampara','Monaragala','Mannar','Mullaitivu','Kilinochchi',
];

const STEPS = [
  { label: 'Delivery', icon: '📍' },
  { label: 'Review', icon: '📋' },
  { label: 'Payment', icon: '💳' },
];

const inputBase =
  'w-full px-4 py-3 rounded-xl border bg-white/90 text-[14px] text-[#1A1A1A] outline-none transition-all focus:ring-2 placeholder:text-black/25 font-medium';
const labelBase = 'text-[12px] font-bold text-black/50 uppercase tracking-[0.06em]';

function StepBar({ step }: { step: number }) {
  return (
    <div className="flex items-center px-6 py-4 border-b border-black/[0.05] flex-shrink-0"
      style={{ background: 'rgba(255,255,255,0.5)' }}>
      {STEPS.map((s, i) => (
        <div key={i} className="flex items-center flex-1">
          <div className="flex items-center gap-2">
            {/* Circle */}
            <div className={`w-8 h-8 rounded-full flex items-center justify-center text-[12px] font-bold flex-shrink-0 transition-all duration-300 ${
              i < step
                ? 'text-white shadow-lg'
                : i === step
                ? 'text-white shadow-lg'
                : 'bg-black/[0.05] text-black/30'
            }`}
            style={i < step
              ? { background: 'linear-gradient(135deg, #2AB8A0, #1E9C87)', boxShadow: '0 3px 10px rgba(42,184,160,0.35)' }
              : i === step
              ? { background: 'linear-gradient(135deg, #FFD700, #F59E0B)', boxShadow: '0 3px 10px rgba(123,47,255,0.35)' }
              : {}}>
              {i < step ? (
                <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="white" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round">
                  <polyline points="20 6 9 17 4 12"/>
                </svg>
              ) : (
                <span>{i + 1}</span>
              )}
            </div>
            {/* Label */}
            <span className={`text-[12px] font-bold whitespace-nowrap ${
              i < step ? 'text-[#2AB8A0]' : i === step ? 'text-[#F59E0B]' : 'text-black/25'
            }`}>
              {s.icon} {s.label}
            </span>
          </div>
          {/* Connector */}
          {i < STEPS.length - 1 && (
            <div className="h-0.5 flex-1 mx-2 rounded-full overflow-hidden bg-black/[0.06]">
              <motion.div
                className="h-full rounded-full"
                style={{ background: 'linear-gradient(90deg, #2AB8A0, #FFD700)' }}
                initial={{ scaleX: 0, originX: 0 }}
                animate={{ scaleX: i < step ? 1 : 0 }}
                transition={{ duration: 0.4 }}
              />
            </div>
          )}
        </div>
      ))}
    </div>
  );
}

export default function CheckoutModal({ cart, onClose, onConfirm, paymentLink, orderNumber, isLoading }: Props) {
  const [step, setStep] = useState(0);
  const [details, setDetails] = useState<DeliveryDetails>({
    name: '', phone: '', email: '', city: '', address: '',
    date: new Date(Date.now() + 86400000).toISOString().split('T')[0],
  });
  const [errors, setErrors] = useState<Partial<DeliveryDetails>>({});
  const [autoFilled, setAutoFilled] = useState(false);
  const [saveProfile, setSaveProfile] = useState(true);

  // Load saved profile on mount
  useEffect(() => {
    try {
      const saved = localStorage.getItem('zara_profile');
      if (saved) {
        const parsed = JSON.parse(saved);
        setDetails(d => ({
          ...d,
          name: parsed.name || '',
          phone: parsed.phone || '',
          email: parsed.email || '',
          city: parsed.city || '',
          address: parsed.address || '',
        }));
        setAutoFilled(true);
      }
    } catch (e) {
      console.error('Error loading saved profile:', e);
    }
  }, []);

  // Save profile and order history when order is placed successfully
  useEffect(() => {
    if (paymentLink && orderNumber) {
      if (saveProfile) {
        try {
          localStorage.setItem('zara_profile', JSON.stringify({
            name: details.name,
            phone: details.phone,
            email: details.email,
            city: details.city,
            address: details.address,
          }));
        } catch (e) {
          console.error('Error saving profile:', e);
        }
      }
      try {
        const historyJson = localStorage.getItem('zara_order_history');
        let history = [];
        if (historyJson) {
          history = JSON.parse(historyJson);
        }
        if (!history.some((o: any) => o.orderNumber === orderNumber)) {
          history.unshift({
            orderNumber,
            date: new Date().toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' }),
            itemsSummary: cart.map(p => p.name).join(', '),
            total: cart.reduce((sum, p) => sum + (p.price || 0), 0)
          });
          if (history.length > 10) history = history.slice(0, 10);
          localStorage.setItem('zara_order_history', JSON.stringify(history));
          window.dispatchEvent(new Event('zara_history_updated'));
        }
      } catch (e) {
        console.error('Error saving order history:', e);
      }
    }
  }, [paymentLink, orderNumber, saveProfile, details, cart]);

  const total = cart.reduce((s, p) => s + (p.price || 0), 0);

  // Auto-fill from saved profile or guest demo
  const handleAutoFill = () => {
    try {
      const saved = localStorage.getItem('zara_profile');
      if (saved) {
        const parsed = JSON.parse(saved);
        setDetails({
          name: parsed.name || '',
          phone: parsed.phone || '',
          email: parsed.email || '',
          city: parsed.city || '',
          address: parsed.address || '',
          date: new Date(Date.now() + 86400000 * 2).toISOString().split('T')[0],
        });
        setAutoFilled(true);
        setErrors({});
        return;
      }
    } catch {}

    // Fallback to guest demo if no profile saved
    setDetails({
      name: 'Nuwan Perera',
      phone: '0771234567',
      email: 'nuwan@example.com',
      city: 'Colombo',
      address: '45, Galle Road, Colombo 03',
      date: new Date(Date.now() + 86400000 * 2).toISOString().split('T')[0],
    });
    setAutoFilled(true);
    setErrors({});
  };

  const validate = () => {
    const e: Partial<DeliveryDetails> = {};
    if (!details.name.trim()) e.name = 'Name is required';
    if (!details.phone.trim() || !/^\d{9,10}$/.test(details.phone.replace(/\s/g, ''))) e.phone = 'Valid phone required';
    if (!details.email.trim() || !details.email.includes('@')) e.email = 'Valid email required';
    if (!details.city) e.city = 'City is required';
    if (!details.address.trim()) e.address = 'Address is required';
    setErrors(e);
    return Object.keys(e).length === 0;
  };

  const handleNext = () => {
    if (step === 0 && !validate()) return;
    if (step === 1) onConfirm(details);
    if (step < 2) setStep(s => s + 1);
  };

  const set = (k: keyof DeliveryDetails, v: string) => {
    setDetails(d => ({ ...d, [k]: v }));
    if (errors[k]) setErrors(e => ({ ...e, [k]: undefined }));
    setAutoFilled(false);
  };

  return (
    <AnimatePresence>
      {/* Overlay */}
      <motion.div
        key="checkout-overlay"
        className="fixed inset-0 z-[60]"
        style={{ background: 'rgba(0,0,0,0.5)', backdropFilter: 'blur(8px)' }}
        initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}
        onClick={onClose}
      />

      {/* Modal */}
      <motion.div
        key="checkout-modal"
        className="fixed top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2 w-[min(620px,96vw)] max-h-[92vh] flex flex-col rounded-3xl overflow-hidden z-[70]"
        style={{
          background: 'rgba(254,250,245,0.98)',
          backdropFilter: 'blur(30px)',
          boxShadow: '0 30px 80px rgba(0,0,0,0.22), 0 6px 20px rgba(0,0,0,0.10)',
        }}
        initial={{ opacity: 0, scale: 0.92, y: 30 }}
        animate={{ opacity: 1, scale: 1, y: 0 }}
        exit={{ opacity: 0, scale: 0.92, y: 30 }}
        transition={{ type: 'spring', damping: 28, stiffness: 250 }}
      >
        {/* Header */}
        <div className="flex items-center gap-4 px-6 py-5 border-b border-black/[0.06] flex-shrink-0">
          <div className="w-11 h-11 rounded-2xl flex items-center justify-center flex-shrink-0"
            style={{
              background: 'linear-gradient(135deg, #7B2FFF, #5C1FFF)',
              boxShadow: '0 6px 16px rgba(123,47,255,0.30)',
            }}>
            <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="white" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
              <path d="M6 2L3 6v14a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2V6l-3-4z"/>
              <line x1="3" y1="6" x2="21" y2="6"/>
              <path d="M16 10a4 4 0 0 1-8 0"/>
            </svg>
          </div>
          <div className="flex-1">
            <h2 className="font-extrabold text-[20px] text-[#1A1A1A] leading-none" style={{ fontFamily: 'Nunito, sans-serif' }}>
              Checkout
            </h2>
            <p className="text-[12px] text-black/40 mt-0.5">
              {cart.length} item{cart.length !== 1 ? 's' : ''} · Rs. {total.toLocaleString()}
            </p>
          </div>
          <button
            onClick={onClose}
            className="w-9 h-9 rounded-xl bg-black/[0.05] text-black/35 flex items-center justify-center hover:bg-black/[0.09] hover:text-[#333] transition-all flex-shrink-0"
          >
            <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
              <line x1="18" y1="6" x2="6" y2="18"/><line x1="6" y1="6" x2="18" y2="18"/>
            </svg>
          </button>
        </div>

        <StepBar step={step} />

        {/* Body */}
        <div className="flex-1 overflow-y-auto scrollbar-thin">
          <AnimatePresence mode="wait">

            {/* ── STEP 0: Delivery ── */}
            {step === 0 && (
              <motion.div key="s0" className="p-6 flex flex-col gap-5"
                initial={{ opacity: 0, x: 24 }} animate={{ opacity: 1, x: 0 }} exit={{ opacity: 0, x: -24 }}
                transition={{ duration: 0.22, ease: [0.4, 0, 0.2, 1] }}>

                {/* Agent auto-fill banner */}
                <div className="flex items-center justify-between gap-3 px-4 py-3 rounded-2xl"
                  style={{ background: 'linear-gradient(135deg, rgba(123,47,255,0.06), rgba(255,215,0,0.03))', border: '1px solid rgba(123,47,255,0.15)' }}>
                  <div className="flex items-center gap-2.5">
                    <div className="w-7 h-7 rounded-lg flex items-center justify-center text-[11px] font-bold text-white"
                      style={{ background: 'linear-gradient(135deg, #2AB8A0, #1E9C87)' }}>Z</div>
                    <div>
                      <p className="text-[12px] font-bold text-[#1A8A78]">Zara can auto-fill</p>
                      <p className="text-[11px] text-black/40">Let the agent fill your delivery details</p>
                    </div>
                  </div>
                  <motion.button
                    onClick={handleAutoFill}
                    className="flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-[12px] font-bold text-[#3B0764] flex-shrink-0 transition-all cursor-pointer"
                    style={{
                      background: 'linear-gradient(135deg, #FFD700, #F59E0B)',
                      boxShadow: '0 3px 10px rgba(123, 47, 255, 0.25)',
                    }}
                    whileHover={{ scale: 1.02 }}
                    whileTap={{ scale: 0.97 }}
                  >
                    {autoFilled ? (
                      <>
                        <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round">
                          <polyline points="20 6 9 17 4 12"/>
                        </svg>
                        Filled!
                      </>
                    ) : (
                      <>✨ Auto-fill</>
                    )}
                  </motion.button>
                </div>

                {autoFilled && (
                  <motion.div
                    className="flex items-center gap-2 px-3.5 py-2 rounded-xl text-[12px] font-medium"
                    style={{ background: 'rgba(123,47,255,0.06)', border: '1px solid rgba(123,47,255,0.12)', color: '#FFD700' }}
                    initial={{ opacity: 0, y: -6 }}
                    animate={{ opacity: 1, y: 0 }}
                  >
                    <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                      <polyline points="20 6 9 17 4 12"/>
                    </svg>
                    Details auto-filled by Zara agent. Review and edit as needed.
                  </motion.div>
                )}

                {/* Full Name */}
                <div className="flex flex-col gap-1.5">
                  <label className={labelBase}>Full Name</label>
                  <input
                    className={`${inputBase} ${errors.name ? 'border-[#FF6B8A] ring-[#FF6B8A]/10' : 'border-black/10 focus:border-[#7B2FFF] focus:ring-[#7B2FFF]/10'}`}
                    placeholder="e.g. Nuwan Perera"
                    value={details.name}
                    onChange={e => set('name', e.target.value)}
                  />
                  {errors.name && <span className="text-[11px] text-[#FF6B8A] font-semibold flex items-center gap-1">⚠ {errors.name}</span>}
                </div>

                {/* Phone + Email */}
                <div className="grid grid-cols-2 gap-3">
                  <div className="flex flex-col gap-1.5">
                    <label className={labelBase}>Phone</label>
                    <input
                      className={`${inputBase} ${errors.phone ? 'border-[#FF6B8A] ring-[#FF6B8A]/10' : 'border-black/10 focus:border-[#7B2FFF] focus:ring-[#7B2FFF]/10'}`}
                      placeholder="07X XXXXXXX"
                      value={details.phone}
                      onChange={e => set('phone', e.target.value)}
                    />
                    {errors.phone && <span className="text-[11px] text-[#FF6B8A] font-semibold">⚠ {errors.phone}</span>}
                  </div>
                  <div className="flex flex-col gap-1.5">
                    <label className={labelBase}>Email</label>
                    <input
                      className={`${inputBase} ${errors.email ? 'border-[#FF6B8A] ring-[#FF6B8A]/10' : 'border-black/10 focus:border-[#7B2FFF] focus:ring-[#7B2FFF]/10'}`}
                      placeholder="you@email.com"
                      value={details.email}
                      onChange={e => set('email', e.target.value)}
                    />
                    {errors.email && <span className="text-[11px] text-[#FF6B8A] font-semibold">⚠ {errors.email}</span>}
                  </div>
                </div>

                {/* City + Date */}
                <div className="grid grid-cols-2 gap-3">
                  <div className="flex flex-col gap-1.5">
                    <label className={labelBase}>Delivery City</label>
                    <select
                      className={`${inputBase} ${errors.city ? 'border-[#FF6B8A] ring-[#FF6B8A]/10' : 'border-black/10 focus:border-[#7B2FFF] focus:ring-[#7B2FFF]/10'}`}
                      value={details.city}
                      onChange={e => set('city', e.target.value)}
                    >
                      <option value="">Select city…</option>
                      {SRI_LANKA_CITIES.map(c => <option key={c}>{c}</option>)}
                    </select>
                    {errors.city && <span className="text-[11px] text-[#FF6B8A] font-semibold">⚠ {errors.city}</span>}
                  </div>
                  <div className="flex flex-col gap-1.5">
                    <label className={labelBase}>Delivery Date</label>
                    <input
                      type="date"
                      className={`${inputBase} border-black/10 focus:border-[#7B2FFF] focus:ring-[#7B2FFF]/10`}
                      value={details.date}
                      min={new Date(Date.now() + 86400000).toISOString().split('T')[0]}
                      onChange={e => set('date', e.target.value)}
                    />
                  </div>
                </div>

                {/* Address */}
                <div className="flex flex-col gap-1.5">
                  <label className={labelBase}>Delivery Address</label>
                  <textarea
                    className={`${inputBase} resize-none ${errors.address ? 'border-[#FF6B8A] ring-[#FF6B8A]/10' : 'border-black/10 focus:border-[#7B2FFF] focus:ring-[#7B2FFF]/10'}`}
                    placeholder="House no, street, area…"
                    rows={2}
                    value={details.address}
                    onChange={e => set('address', e.target.value)}
                  />
                  {errors.address && <span className="text-[11px] text-[#FF6B8A] font-semibold">⚠ {errors.address}</span>}
                </div>

                {/* Save profile details checkbox */}
                <label className="flex items-center gap-2 mt-2 cursor-pointer select-none text-[12px] font-bold text-black/50">
                  <input
                    type="checkbox"
                    checked={saveProfile}
                    onChange={e => setSaveProfile(e.target.checked)}
                    className="w-4 h-4 rounded border-black/10 text-[#7B2FFF] focus:ring-[#7B2FFF]/20 cursor-pointer"
                  />
                  <span>Save details to my Zara Profile for next time</span>
                </label>
              </motion.div>
            )}

            {/* ── STEP 1: Review ── */}
            {step === 1 && (
              <motion.div key="s1" className="p-6 flex flex-col gap-4"
                initial={{ opacity: 0, x: 24 }} animate={{ opacity: 1, x: 0 }} exit={{ opacity: 0, x: -24 }}
                transition={{ duration: 0.22, ease: [0.4, 0, 0.2, 1] }}>

                <p className="text-[11px] font-bold uppercase tracking-[0.08em] text-black/35">Order Review</p>

                {/* Cart items */}
                <div className="flex flex-col gap-2 max-h-[200px] overflow-y-auto rounded-2xl border border-black/[0.06] p-3 bg-white/70 scrollbar-thin">
                  {cart.map((item, i) => (
                    <div key={i} className="flex items-center gap-3 py-2 border-b border-black/[0.04] last:border-0">
                      <div className="w-10 h-10 rounded-xl overflow-hidden flex items-center justify-center text-[18px] flex-shrink-0"
                        style={{ background: 'linear-gradient(135deg, rgba(123,47,255,0.08), rgba(123,47,255,0.03))' }}>
                        {item.image ? <img src={item.image} alt={item.name} className="w-full h-full object-cover" /> : '🛍️'}
                      </div>
                      <div className="flex-1 min-w-0">
                        <p className="text-[13px] font-semibold text-[#1A1A1A] truncate">{item.name}</p>
                        {item.category && <p className="text-[10px] text-black/35">{item.category}</p>}
                      </div>
                      <span className="text-[13px] font-bold text-[#7B2FFF] flex-shrink-0">Rs. {item.price?.toLocaleString()}</span>
                    </div>
                  ))}
                </div>

                {/* Price summary */}
                <div className="rounded-2xl p-4 flex flex-col gap-2.5"
                  style={{ background: 'rgba(123,47,255,0.04)', border: '1px solid rgba(123,47,255,0.10)' }}>
                  <div className="flex justify-between text-[13px] text-[#444]">
                    <span>Subtotal ({cart.length} items)</span>
                    <span className="font-medium">Rs. {total.toLocaleString()}</span>
                  </div>
                  <div className="flex justify-between text-[13px] text-[#444]">
                    <span>Delivery fee</span>
                    <span className="text-[11px] text-black/40 italic">Calculated at checkout</span>
                  </div>
                  <div className="flex justify-between font-bold text-[16px] text-[#7B2FFF] pt-2 border-t border-[rgba(123,47,255,0.12)] font-[family-name:var(--font-nunito)]">
                    <span>Total (approx.)</span>
                    <span>Rs. {total.toLocaleString()}+</span>
                  </div>
                </div>

                {/* Delivery summary card */}
                <div className="rounded-2xl p-4 flex flex-col gap-2.5"
                  style={{ background: 'rgba(42,184,160,0.04)', border: '1px solid rgba(42,184,160,0.12)' }}>
                  <p className="text-[11px] font-bold uppercase tracking-[0.07em] text-[#2AB8A0]">Delivery Details</p>
                  {[
                    { icon: '👤', label: 'Name', value: details.name },
                    { icon: '📍', label: 'City', value: details.city },
                    { icon: '🏠', label: 'Address', value: details.address },
                    { icon: '📞', label: 'Phone', value: details.phone },
                    { icon: '✉️', label: 'Email', value: details.email },
                    { icon: '📅', label: 'Date', value: new Date(details.date).toLocaleDateString('en-LK', { weekday: 'short', month: 'short', day: 'numeric' }) },
                  ].map(row => (
                    <div key={row.label} className="flex items-start gap-2 text-[12px]">
                      <span className="flex-shrink-0">{row.icon}</span>
                      <span className="text-black/40 font-medium min-w-[52px]">{row.label}</span>
                      <span className="font-semibold text-[#1A1A1A] flex-1">{row.value}</span>
                    </div>
                  ))}
                </div>
              </motion.div>
            )}

            {/* ── STEP 2: Payment ── */}
            {step === 2 && (
              <motion.div key="s2" className="p-6 flex flex-col gap-4"
                initial={{ opacity: 0, x: 24 }} animate={{ opacity: 1, x: 0 }} exit={{ opacity: 0, x: -24 }}
                transition={{ duration: 0.22, ease: [0.4, 0, 0.2, 1] }}>

                {isLoading ? (
                  <div className="flex flex-col items-center justify-center gap-5 py-14 text-center">
                    <div className="relative">
                      <div className="w-16 h-16 rounded-full border-[3px] border-[rgba(123,47,255,0.12)] border-t-[#7B2FFF] animate-spin-smooth" />
                      <div className="absolute inset-0 flex items-center justify-center text-[20px]">🛒</div>
                    </div>
                    <div>
                      <p className="text-[16px] font-bold text-[#1A1A1A]" style={{ fontFamily: 'Nunito, sans-serif' }}>Creating your order…</p>
                      <p className="text-[12px] text-black/40 mt-1">Connecting to Kapruka checkout</p>
                    </div>
                    <div className="flex items-center gap-2 px-4 py-2 rounded-full text-[12px] font-medium"
                      style={{ background: 'rgba(123,47,255,0.07)', border: '1px solid rgba(123,47,255,0.15)', color: '#7B2FFF' }}>
                      <span className="w-2 h-2 rounded-full bg-[#7B2FFF] animate-blink" />
                      Processing payment details
                    </div>
                  </div>
                ) : paymentLink ? (
                  <div className="flex flex-col items-center text-center gap-4 py-8">
                    <motion.div
                      className="w-20 h-20 rounded-full flex items-center justify-center"
                      style={{
                        background: 'linear-gradient(135deg, #2AB8A0, #1E9C87)',
                        boxShadow: '0 10px 30px rgba(42,184,160,0.40)',
                      }}
                      initial={{ scale: 0, rotate: -30 }}
                      animate={{ scale: 1, rotate: 0 }}
                      transition={{ type: 'spring', delay: 0.1, damping: 15 }}
                    >
                      <svg width="36" height="36" viewBox="0 0 24 24" fill="none" stroke="white" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round">
                        <polyline points="20 6 9 17 4 12"/>
                      </svg>
                    </motion.div>

                    <motion.div initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.2 }}>
                      <h3 className="font-extrabold text-[24px] text-[#1A1A1A]" style={{ fontFamily: 'Nunito, sans-serif' }}>
                        Order Created! 🎉
                      </h3>
                      {orderNumber && (
                        <div className="inline-flex items-center gap-2 mt-2 px-4 py-1.5 rounded-full text-[13px] font-bold"
                          style={{ background: 'rgba(42,184,160,0.08)', border: '1px solid rgba(42,184,160,0.20)', color: '#1A8A78' }}>
                          <span className="w-2 h-2 rounded-full bg-[#2AB8A0]" />
                          Order #{orderNumber}
                        </div>
                      )}
                    </motion.div>

                    <motion.p className="text-[13px] text-black/45 max-w-[280px] leading-relaxed"
                      initial={{ opacity: 0 }} animate={{ opacity: 1 }} transition={{ delay: 0.3 }}>
                      Your order is confirmed! Click below to complete payment on Kapruka.
                    </motion.p>

                    <motion.a
                      href={paymentLink}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="flex items-center gap-3 px-8 py-4 rounded-2xl text-[#3B0764] font-extrabold text-[15px] no-underline mt-1 cursor-pointer"
                      style={{
                        background: 'linear-gradient(135deg, #FFD700 0%, #F59E0B 100%)',
                        boxShadow: '0 8px 24px rgba(123, 47, 255, 0.40)',
                        fontFamily: 'Nunito, sans-serif',
                      }}
                      initial={{ opacity: 0, y: 10 }}
                      animate={{ opacity: 1, y: 0 }}
                      transition={{ delay: 0.4 }}
                      whileHover={{ y: -2, boxShadow: '0 12px 30px rgba(123, 47, 255, 0.55)' }}
                      whileTap={{ scale: 0.97 }}
                    >
                      <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round">
                        <rect x="1" y="4" width="22" height="16" rx="2" ry="2"/><line x1="1" y1="10" x2="23" y2="10"/>
                      </svg>
                      Pay Now on Kapruka
                      <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round">
                        <path d="M18 13v6a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2h6"/><polyline points="15 3 21 3 21 9"/><line x1="10" y1="14" x2="21" y2="3"/>
                      </svg>
                    </motion.a>

                    <p className="text-[11px] text-black/35 flex items-center gap-1.5">
                      <svg width="11" height="11" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                        <circle cx="12" cy="12" r="10"/><line x1="12" y1="8" x2="12" y2="12"/><line x1="12" y1="16" x2="12.01" y2="16"/>
                      </svg>
                      Save your order number to track delivery later
                    </p>
                  </div>
                ) : (
                  <div className="flex flex-col items-center gap-4 py-10 text-center">
                    <div className="text-[44px]">⚠️</div>
                    <div>
                      <h3 className="text-[17px] font-bold text-[#1A1A1A]">Couldn&apos;t create order</h3>
                      <p className="text-[13px] text-black/45 mt-1">Please try again or contact Kapruka support.</p>
                    </div>
                    <button
                      className="px-6 py-3 rounded-xl text-[13px] font-bold text-[#555] transition-all hover:bg-black/[0.04]"
                      style={{ border: '1.5px solid rgba(0,0,0,0.10)' }}
                      onClick={() => setStep(1)}
                    >
                      ← Go Back
                    </button>
                  </div>
                )}
              </motion.div>
            )}
          </AnimatePresence>
        </div>

        {/* Footer */}
        <div className="flex gap-3 px-6 py-4 border-t border-black/[0.06] flex-shrink-0 justify-end"
          style={{ background: 'rgba(245,239,230,0.70)' }}>
          {step > 0 && step < 2 && !isLoading && (
            <button
              className="px-5 py-3 rounded-xl text-[13px] font-bold text-[#555] transition-all hover:bg-black/[0.04]"
              style={{ border: '1.5px solid rgba(0,0,0,0.09)' }}
              onClick={() => setStep(s => s - 1)}
            >
              ← Back
            </button>
          )}
          {step < 2 && (
            <motion.button
              className="px-7 py-3 rounded-xl text-[#3B0764] font-bold text-[14px] flex items-center gap-2 transition-all disabled:opacity-55 disabled:cursor-not-allowed cursor-pointer"
              style={{
                background: 'linear-gradient(135deg, #FFD700 0%, #F59E0B 100%)',
                boxShadow: '0 4px 14px rgba(123, 47, 255, 0.35)',
                fontFamily: 'Nunito, sans-serif',
              }}
              onClick={handleNext}
              disabled={isLoading}
              whileHover={{ y: -1 }}
              whileTap={{ scale: 0.97 }}
            >
              {step === 0 ? (
                <>Review Order <span>→</span></>
              ) : isLoading ? (
                <>
                  <div className="w-4 h-4 border-2 border-purple-950/30 border-t-purple-950 rounded-full animate-spin-smooth" />
                  Processing…
                </>
              ) : (
                <>Place Order & Pay →</>
              )}
            </motion.button>
          )}
          {step === 2 && !isLoading && (
            <motion.button
              className="px-6 py-3 rounded-xl text-[14px] font-bold transition-all"
              style={{
                background: 'rgba(42,184,160,0.12)',
                border: '1px solid rgba(42,184,160,0.25)',
                color: '#1A8A78',
              }}
              onClick={onClose}
              whileHover={{ background: 'rgba(42,184,160,0.20)' }}
              whileTap={{ scale: 0.97 }}
            >
              Done ✓
            </motion.button>
          )}
        </div>
      </motion.div>
    </AnimatePresence>
  );
}

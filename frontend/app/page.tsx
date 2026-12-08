'use client';

import React, { useCallback, useEffect, useMemo, useState } from 'react';

const API_URL = process.env.NEXT_PUBLIC_API_URL || 'http://127.0.0.1:8000';

interface StockItem {
  name?: string | null;
  Umur?: number | null; // Stok porsi tersedia
  description?: string | null;
  price?: number | null;
}
interface StoredRecord {
  id: number;
  item: StockItem;
}
type OrderStatus = 'Menunggu' | 'Dimasak' | 'Siap Diambil' | 'Selesai' | 'Dibatalkan';
interface CartEntry {
  record: StoredRecord;
  qty: number;
  spicyLevel: string;
  note: string;
}
interface OrderItemApi {
  item_id: number;
  name: string;
  price: number;
  qty: number;
  spicyLevel: string;
  note?: string;
}
interface OrderRecord {
  orderId: string;
  customerName: string;
  tableOrType: string;
  items: OrderItemApi[];
  totalPrice: number;
  status: OrderStatus;
  createdAt: string;
}

const ORDER_STATUSES: OrderStatus[] = ['Menunggu', 'Dimasak', 'Siap Diambil', 'Selesai', 'Dibatalkan'];
const TRACK_STEPS: OrderStatus[] = ['Menunggu', 'Dimasak', 'Siap Diambil', 'Selesai'];
const TABLE_OPTIONS = ['Meja 01', 'Meja 04', 'Meja 08', 'Bawa pulang'];

const SPICE_LEVELS = [
  { value: 'Level 0 (Manis)', n: 0 },
  { value: 'Level 1', n: 1 },
  { value: 'Level 3', n: 3 },
  { value: 'Level 5', n: 5 },
  { value: 'Level 8', n: 8 },
];

/* Kategori ditebak dari nama/deskripsi menu */
const CATEGORIES = [
  { id: 'semua', label: 'Semua', emoji: '🍽️', test: (_name: string, _desc: string) => true },
  { id: 'mie', label: 'Mie', emoji: '🍜', test: (name: string) => /\bmie?\b|mi\s/.test(name) },
  { id: 'dimsum', label: 'Dimsum', emoji: '🥟', test: (name: string, desc: string) => !/\bmie?\b|mi\s/.test(name) && /dimsum|pangsit|siomay|hakau|ceker|lumpia/.test(`${name} ${desc}`) },
  { id: 'camilan', label: 'Camilan', emoji: '🍤', test: (name: string, desc: string) => !/\bmie?\b|mi\s/.test(name) && /udang|keju|goreng|tahu|kentang|camilan|crispy/.test(`${name} ${desc}`) },
  { id: 'minuman', label: 'Minuman', emoji: '🧋', test: (name: string, desc: string) => /\bes\b|teh|jeruk|kopi|susu|jus|minum|soda|lemon/.test(`${name} ${desc}`) },
] as const;
type CategoryId = (typeof CATEGORIES)[number]['id'];

const emojiFor = (item: StockItem) => {
  const name = (item.name ?? '').toLowerCase();
  const full = `${name} ${item.description ?? ''}`.toLowerCase();
  if (/\bmie?\b|mi\s/.test(name)) return '🍜';
  if (/\bes\b|teh|jeruk|kopi|susu|jus|minum|soda|lemon/.test(full)) return '🧋';
  if (/udang/.test(full)) return '🍤';
  if (/dimsum|pangsit|siomay|hakau|ceker/.test(full)) return '🥟';
  if (/ayam/.test(full)) return '🍗';
  return '🍽️';
};

/* Pemetaan foto produk realistis di folder public/images/ */
const imageFor = (item: StockItem): string => {
  const name = (item.name ?? '').toLowerCase();
  const full = `${name} ${item.description ?? ''}`.toLowerCase();

  if (/\bmie?\b|mi\s/.test(name)) {
    if (/setan|gurih|asin|suit/.test(name)) return '/images/mi-setan.jpg';
    return '/images/mi-iblis.jpg';
  }
  if (/udang|keju/.test(full)) return '/images/udang-keju.jpg';
  if (/\bes\b|gobak|teklek|sluku|petak|teh|jeruk|kopi|susu|jus|minum|soda|lemon/.test(full)) {
    return '/images/es-gobak-sodor.jpg';
  }
  if (/dimsum|pangsit|siomay|hakau|ceker|lumpia/.test(full)) return '/images/udang-keju.jpg';
  return '/images/mi-setan.jpg';
};

function ProductThumb({
  item,
  imgClassName,
  fallbackClassName,
}: {
  item: StockItem;
  imgClassName: string;
  fallbackClassName: string;
}) {
  const src = imageFor(item);
  const [failedSrc, setFailedSrc] = useState<string | null>(null);

  if (failedSrc === src) {
    return <span className={fallbackClassName}>{emojiFor(item)}</span>;
  }

  return (
    <img
      src={src}
      alt={item.name ?? 'Foto menu'}
      onError={() => setFailedSrc(src)}
      className={imgClassName}
      loading="lazy"
    />
  );
}

const HERO_SLIDES = [
  { tag: 'Hot & Pedas', title: 'Mie Pedas yang Bikin Nagih!', sub: 'Dimasak dadakan, level pedasnya kamu yang atur.', big: '🍜', side: ['🌶️', '🥟'] },
  { tag: 'Camilan', title: 'Dimsum & Udang Keju Renyah', sub: 'Teman makan mie yang paling pas.', big: '🥟', side: ['🍤', '🧀'] },
  { tag: 'Segar', title: 'Es Manis Peredam Pedas', sub: 'Wajib buat yang berani level 8.', big: '🧋', side: ['🍹', '🧊'] },
];

const formatRupiah = (amount?: number | null) => {
  if (amount === null || amount === undefined || Number.isNaN(amount)) return 'Rp0';
  return new Intl.NumberFormat('id-ID', { style: 'currency', currency: 'IDR', maximumFractionDigits: 0 }).format(amount);
};

const ICONS = {
  bell: 'M6 8a6 6 0 1 1 12 0c0 7 3 9 3 9H3s3-2 3-9M10.3 21a1.94 1.94 0 0 0 3.4 0',
  bag: 'M6 2 3 6v14a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2V6l-3-4zM3 6h18M16 10a4 4 0 0 1-8 0',
  search: 'M11 19a8 8 0 1 0 0-16 8 8 0 0 0 0 16zM21 21l-4.3-4.3',
  sliders: 'M4 21v-7M4 10V3M12 21v-9M12 8V3M20 21v-5M20 12V3M1 14h6M9 8h6M17 16h6',
  heart: 'M19 14c1.49-1.46 3-3.21 3-5.5A5.5 5.5 0 0 0 16.5 3c-1.76 0-3 .5-4.5 2-1.5-1.5-2.74-2-4.5-2A5.5 5.5 0 0 0 2 8.5c0 2.3 1.5 4.05 3 5.5l7 7z',
  home: 'M3 10.5 12 3l9 7.5V20a1 1 0 0 1-1 1h-5v-6H9v6H4a1 1 0 0 1-1-1z',
  grid: 'M3 3h7v7H3zM14 3h7v7h-7zM14 14h7v7h-7zM3 14h7v7H3z',
  receipt: 'M4 2v20l3-2 2 2 3-2 3 2 2-2 3 2V2l-3 2-2-2-3 2-3-2-2 2zM8 8h8M8 12h8M8 16h5',
  shield: 'M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10z',
  arrow: 'M5 12h14M12 5l7 7-7 7',
  close: 'M18 6 6 18M6 6l12 12',
  plus: 'M12 5v14M5 12h14',
  minus: 'M5 12h14',
  check: 'M20 6 9 17l-5-5',
  logout: 'M9 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h4M16 17l5-5-5-5M21 12H9',
};

function Icon({ name, className = 'h-5 w-5', filled = false }: { name: keyof typeof ICONS; className?: string; filled?: boolean }) {
  return (
    <svg viewBox="0 0 24 24" className={className} fill={filled ? 'currentColor' : 'none'} stroke="currentColor" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d={ICONS[name]} />
    </svg>
  );
}

const GLOBAL_CSS = `
@import url('https://fonts.googleapis.com/css2?family=Plus+Jakarta+Sans:wght@400;500;600;700;800&display=swap');
.app{font-family:'Plus Jakarta Sans',system-ui,sans-serif;-webkit-tap-highlight-color:transparent}
.no-scrollbar{scrollbar-width:none}.no-scrollbar::-webkit-scrollbar{display:none}
.press{transition:transform .12s ease,background-color .2s,color .2s,box-shadow .2s}
.press:active:not(:disabled){transform:scale(.92)}
@keyframes cardIn{from{opacity:0;transform:translateY(14px)}to{opacity:1;transform:none}}
.card-in{animation:cardIn .5s cubic-bezier(.2,.7,.2,1) both}
@keyframes heroIn{from{opacity:0;transform:translateX(24px)}to{opacity:1;transform:none}}
.hero-in{animation:heroIn .6s cubic-bezier(.2,.7,.2,1) both}
@keyframes heroEmoji{from{opacity:0;transform:scale(.6) rotate(-12deg)}to{opacity:1;transform:none}}
.hero-emoji{animation:heroEmoji .7s cubic-bezier(.3,1.4,.5,1) both}
@keyframes float{0%,100%{transform:translateY(0)}50%{transform:translateY(-8px)}}
.float{animation:float 3s ease-in-out infinite}
@keyframes pop{0%{transform:scale(.5);opacity:0}70%{transform:scale(1.15)}100%{transform:scale(1);opacity:1}}
.pop{display:inline-block;animation:pop .4s cubic-bezier(.3,1.4,.5,1)}
@keyframes bump{0%{transform:scale(1)}35%{transform:scale(1.5)}100%{transform:scale(1)}}
.bump{animation:bump .35s ease-out}
@keyframes slideIn{from{opacity:0;transform:translateX(16px)}to{opacity:1;transform:none}}
.slide-in{animation:slideIn .3s ease-out both}
@keyframes fadeIn{from{opacity:0}to{opacity:1}}
.fade-in{animation:fadeIn .25s ease-out both}
@keyframes sheetUp{from{transform:translateY(100%)}to{transform:none}}
.sheet-up{animation:sheetUp .4s cubic-bezier(.2,.8,.2,1) both}
@media (min-width:768px){.sheet-up{animation:pop .35s cubic-bezier(.3,1.3,.5,1) both}}
@keyframes stamp{0%{opacity:0;transform:scale(1.8) rotate(-8deg)}60%{opacity:1;transform:scale(.95) rotate(-2deg)}100%{transform:scale(1) rotate(-2deg)}}
.stamp{display:inline-block;animation:stamp .55s .15s cubic-bezier(.2,.8,.3,1) both}
@keyframes ring{0%{box-shadow:0 0 0 0 rgba(232,70,30,.45)}100%{box-shadow:0 0 0 14px rgba(232,70,30,0)}}
.ring-pulse{animation:ring 1.8s ease-out infinite}
@keyframes toastIn{from{opacity:0;transform:translateY(-14px)}to{opacity:1;transform:none}}
.toast{animation:toastIn .3s ease-out}
.app :focus-visible{outline:2px solid #e8461e;outline-offset:2px}
@media (prefers-reduced-motion:reduce){.app *{animation:none!important;transition:none!important}}
`;

function StatusTrack({ status }: { status: OrderStatus }) {
  if (status === 'Dibatalkan') return <p className="text-xs font-semibold text-[#d0342c]">Pesanan dibatalkan</p>;
  const idx = TRACK_STEPS.indexOf(status);
  return (
    <div>
      <div className="relative h-1.5 overflow-hidden rounded-full bg-[#f5e6da]">
        <div className="absolute inset-y-0 left-0 rounded-full bg-gradient-to-r from-[#ff8a3d] to-[#e8461e] transition-[width] duration-700 ease-out" style={{ width: `${Math.max((idx / 3) * 100, 5)}%` }} />
      </div>
      <div className="mt-1.5 grid grid-cols-4 text-[10px] md:text-[11px]">
        {TRACK_STEPS.map((s, i) => (
          <span key={s} className={`${i === 0 ? 'text-left' : i === 3 ? 'text-right' : 'text-center'} ${i <= idx ? 'font-bold text-[#2b1d17]' : 'text-[#b9a597]'}`}>{s}</span>
        ))}
      </div>
    </div>
  );
}

export default function FoodOrderDashboardPage() {
  const [roleMode, setRoleMode] = useState<'user' | 'admin'>('user');
  const [userTab, setUserTab] = useState<'menu' | 'keranjang' | 'pesanan'>('menu');
  const [adminTab, setAdminTab] = useState<'pesanan' | 'produk' | 'json'>('pesanan');
  const [searchQuery, setSearchQuery] = useState('');
  const [category, setCategory] = useState<CategoryId>('semua');
  const [onlyAvailable, setOnlyAvailable] = useState(false);
  const [showAll, setShowAll] = useState(false);
  const [favorites, setFavorites] = useState<number[]>([]);
  const [heroIdx, setHeroIdx] = useState(0);

  const [apiConnected, setApiConnected] = useState(false);
  const [username, setUsername] = useState('admin');
  const [password, setPassword] = useState('agung123');
  const [token, setToken] = useState('');
  const [loggedInUser, setLoggedInUser] = useState('');
  const [authLoading, setAuthLoading] = useState(false);

  const [targetId, setTargetId] = useState('1');
  const [name, setName] = useState('');
  const [umur, setUmur] = useState('');
  const [description, setDescription] = useState('');
  const [price, setPrice] = useState('');

  const [selectedId, setSelectedId] = useState<number | null>(null);
  const [selectedItem, setSelectedItem] = useState<StockItem | null>(null);
  const [records, setRecords] = useState<StoredRecord[]>([]);
  const [cart, setCart] = useState<CartEntry[]>([]);
  const [customerName, setCustomerName] = useState('');
  const [tableOrType, setTableOrType] = useState('Meja 04');
  const [selectedSpicy, setSelectedSpicy] = useState('Level 3');
  const [orderNote, setOrderNote] = useState('');
  const [orders, setOrders] = useState<OrderRecord[]>([]);
  const [lastCreatedOrder, setLastCreatedOrder] = useState<OrderRecord | null>(null);
  const [showSuccess, setShowSuccess] = useState(false);
  const [flashId, setFlashId] = useState<number | null>(null);
  const [confirmDeleteId, setConfirmDeleteId] = useState<number | null>(null);

  const [busy, setBusy] = useState(false);
  const [feedback, setFeedback] = useState<{ type: 'success' | 'error' | 'info'; message: string } | null>(null);

  useEffect(() => {
    if (!feedback) return;
    const t = setTimeout(() => setFeedback(null), 3800);
    return () => clearTimeout(t);
  }, [feedback]);

  // Banner promo berganti otomatis
  useEffect(() => {
    const t = setInterval(() => setHeroIdx((i) => (i + 1) % HERO_SLIDES.length), 5000);
    return () => clearInterval(t);
  }, []);

  const syncFromBackend = useCallback(async () => {
    try {
      const [itemsRes, ordersRes] = await Promise.all([fetch(`${API_URL}/items`), fetch(`${API_URL}/orders`)]);
      if (itemsRes.ok) {
        const itemsJson = await itemsRes.json();
        setRecords(Array.isArray(itemsJson.items) ? itemsJson.items : []);
        setApiConnected(true);
      }
      if (ordersRes.ok) {
        const ordersJson = await ordersRes.json();
        setOrders(Array.isArray(ordersJson.orders) ? ordersJson.orders : []);
      }
    } catch {
      setApiConnected(false);
    }
  }, []);

  useEffect(() => {
    const savedToken = localStorage.getItem('jwt_token');
    const savedUser = localStorage.getItem('jwt_user');
    if (savedToken) {
      setToken(savedToken);
      if (savedUser) setLoggedInUser(savedUser);
    }
    syncFromBackend();
  }, [syncFromBackend]);

  const goTo = (tab: 'menu' | 'keranjang' | 'pesanan') => {
    setRoleMode('user');
    setUserTab(tab);
    if (window.matchMedia('(min-width: 768px)').matches) {
      setTimeout(() => document.getElementById(`sec-${tab}`)?.scrollIntoView({ behavior: 'smooth', block: 'start' }), 50);
    } else {
      window.scrollTo({ top: 0, behavior: 'smooth' });
    }
  };

  const parseId = (): number | null => {
    const parsed = Number(targetId);
    if (!targetId.trim() || !Number.isInteger(parsed) || parsed <= 0) {
      setFeedback({ type: 'error', message: 'ID menu harus bilangan bulat positif, misalnya 1.' });
      return null;
    }
    return parsed;
  };

  const buildPayload = (): StockItem => ({
    name: name.trim() ? name.trim() : null,
    Umur: umur.trim() !== '' ? Number(umur) : null,
    description: description.trim() ? description.trim() : null,
    price: price.trim() !== '' ? Number(price) : null,
  });

  const fillFormFromItem = (id: number, item: StockItem) => {
    setTargetId(String(id));
    setName(item.name ?? '');
    setUmur(item.Umur !== null && item.Umur !== undefined ? String(item.Umur) : '');
    setDescription(item.description ?? '');
    setPrice(item.price !== null && item.price !== undefined ? String(item.price) : '');
    setSelectedId(id);
    setSelectedItem(item);
  };

  const prepareNewProductForm = () => {
    const nextId = records.length > 0 ? Math.max(...records.map((r) => r.id)) + 1 : 1;
    setTargetId(String(nextId));
    setName('');
    setUmur('30');
    setDescription('');
    setPrice('');
    setSelectedId(null);
    setSelectedItem(null);
    setFeedback({ type: 'info', message: `Form dikosongkan untuk menu baru #${nextId}.` });
  };

  const handleLogin = async (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    setAuthLoading(true);
    setFeedback(null);
    try {
      const res = await fetch(`${API_URL}/login`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ username, password }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.detail || 'Username atau password salah.');
      setToken(data.access_token);
      setLoggedInUser(username);
      localStorage.setItem('jwt_token', data.access_token);
      localStorage.setItem('jwt_user', username);
      setApiConnected(true);
      await syncFromBackend();
      setFeedback({ type: 'success', message: `Masuk sebagai ${username}.` });
    } catch (err) {
      setFeedback({ type: 'error', message: err instanceof Error ? err.message : 'Login gagal. Cek koneksi ke server.' });
    } finally {
      setAuthLoading(false);
    }
  };

  const handleLogout = () => {
    setToken('');
    setLoggedInUser('');
    localStorage.removeItem('jwt_token');
    localStorage.removeItem('jwt_user');
    setFeedback({ type: 'info', message: 'Kamu sudah keluar dari mode admin.' });
  };

  const requireAdminToken = (): string | null => {
    if (!token) {
      setFeedback({ type: 'error', message: 'Masuk sebagai admin dulu untuk melakukan ini.' });
      return null;
    }
    return token;
  };

  const handleGetItem = async (customId?: number) => {
    const id = customId ?? parseId();
    if (!id) return;
    setBusy(true);
    setFeedback(null);
    try {
      const res = await fetch(`${API_URL}/items/${id}`);
      const data = await res.json();
      setApiConnected(true);
      if (!res.ok) throw new Error(data.detail || `Menu #${id} tidak ditemukan.`);
      fillFormFromItem(id, data.item);
      setFeedback({ type: 'success', message: `Menu #${id} dimuat ke form.` });
    } catch (err) {
      setFeedback({ type: 'error', message: err instanceof Error ? err.message : 'Gagal memuat menu.' });
    } finally {
      setBusy(false);
    }
  };

  const handleSaveMenuAuto = async (e?: React.FormEvent) => {
    if (e) e.preventDefault();
    const jwtToken = requireAdminToken();
    const id = parseId();
    if (!jwtToken || !id) return;
    const payload = buildPayload();
    if (!payload.name) {
      setFeedback({ type: 'error', message: 'Nama menu wajib diisi.' });
      return;
    }
    setBusy(true);
    setFeedback(null);
    const exists = records.some((r) => r.id === id);
    const method = exists ? 'PUT' : 'POST';
    try {
      const res = await fetch(`${API_URL}/items/${id}`, {
        method,
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${jwtToken}` },
        body: JSON.stringify(payload),
      });
      const data = await res.json();
      if (!res.ok) {
        if (res.status === 401) handleLogout();
        throw new Error(data.detail || 'Menu gagal disimpan.');
      }
      await syncFromBackend();
      setSelectedId(id);
      setSelectedItem(data.item ?? payload);
      setFeedback({ type: 'success', message: exists ? `"${payload.name}" diperbarui.` : `"${payload.name}" ditambahkan ke menu.` });
    } catch (err) {
      setFeedback({ type: 'error', message: err instanceof Error ? err.message : 'Menu gagal disimpan.' });
    } finally {
      setBusy(false);
    }
  };

  const handleDeleteItem = async (customId?: number) => {
    const jwtToken = requireAdminToken();
    const id = customId ?? parseId();
    if (!jwtToken || !id) return;
    setBusy(true);
    setFeedback(null);
    try {
      const res = await fetch(`${API_URL}/items/${id}`, { method: 'DELETE', headers: { Authorization: `Bearer ${jwtToken}` } });
      const data = await res.json();
      if (!res.ok) {
        if (res.status === 401) handleLogout();
        throw new Error(data.detail || 'Menu gagal dihapus.');
      }
      await syncFromBackend();
      if (selectedId === id) {
        setSelectedId(null);
        setSelectedItem(null);
      }
      setFeedback({ type: 'success', message: data.message || `Menu #${id} dihapus.` });
    } catch (err) {
      setFeedback({ type: 'error', message: err instanceof Error ? err.message : 'Menu gagal dihapus.' });
    } finally {
      setBusy(false);
      setConfirmDeleteId(null);
    }
  };

  const handleAddToCart = (rec: StoredRecord) => {
    const stock = rec.item.Umur ?? 0;
    if (stock <= 0) {
      setFeedback({ type: 'error', message: `${rec.item.name || 'Menu ini'} sedang habis.` });
      return;
    }
    setCart((prev) => {
      const idx = prev.findIndex((c) => c.record.id === rec.id && c.spicyLevel === selectedSpicy && c.note.trim() === orderNote.trim());
      if (idx > -1) {
        const next = [...prev];
        next[idx] = { ...next[idx], qty: next[idx].qty + 1 };
        return next;
      }
      return [...prev, { record: rec, qty: 1, spicyLevel: selectedSpicy, note: orderNote.trim() }];
    });
    setFlashId(rec.id);
    setTimeout(() => setFlashId((cur) => (cur === rec.id ? null : cur)), 900);
  };

  const handleUpdateCartQty = (index: number, delta: number) => {
    setCart((prev) => prev.map((entry, idx) => (idx === index ? { ...entry, qty: entry.qty + delta } : entry)).filter((entry) => entry.qty > 0));
  };

  const cartTotal = useMemo(() => cart.reduce((sum, e) => sum + (e.record.item.price ?? 0) * e.qty, 0), [cart]);
  const cartCount = useMemo(() => cart.reduce((sum, e) => sum + e.qty, 0), [cart]);

  const handleCheckoutOrder = async (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    if (cart.length === 0) {
      setFeedback({ type: 'error', message: 'Pilih minimal satu menu sebelum memesan.' });
      return;
    }
    setBusy(true);
    setFeedback(null);
    try {
      const res = await fetch(`${API_URL}/orders`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          customerName: customerName.trim() || 'Pelanggan',
          tableOrType,
          totalPrice: cartTotal,
          items: cart.map((c) => ({
            item_id: c.record.id,
            name: c.record.item.name ?? 'Menu',
            price: c.record.item.price ?? 0,
            qty: c.qty,
            spicyLevel: c.spicyLevel,
            note: c.note,
          })),
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.detail || 'Pesanan gagal dikirim.');
      setLastCreatedOrder(data.order as OrderRecord);
      setShowSuccess(true);
      setCart([]);
      setOrderNote('');
      await syncFromBackend();
    } catch (err) {
      setFeedback({ type: 'error', message: err instanceof Error ? err.message : 'Pesanan gagal dikirim. Cek koneksi ke server.' });
    } finally {
      setBusy(false);
    }
  };

  const handleUpdateOrderStatus = async (orderId: string, nextStatus: OrderStatus) => {
    const jwtToken = requireAdminToken();
    if (!jwtToken) return;
    setBusy(true);
    try {
      const res = await fetch(`${API_URL}/orders/${orderId}/status`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${jwtToken}` },
        body: JSON.stringify({ status: nextStatus }),
      });
      const data = await res.json();
      if (!res.ok) {
        if (res.status === 401) handleLogout();
        throw new Error(data.detail || 'Status gagal diubah.');
      }
      await syncFromBackend();
      setFeedback({ type: 'success', message: `${orderId} sekarang "${nextStatus}".` });
    } catch (err) {
      setFeedback({ type: 'error', message: err instanceof Error ? err.message : 'Status gagal diubah.' });
    } finally {
      setBusy(false);
    }
  };

  const filteredRecords = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    const cat = CATEGORIES.find((c) => c.id === category)!;
    return records.filter((r) => {
      const itemName = (r.item.name ?? '').toLowerCase();
      const itemDesc = (r.item.description ?? '').toLowerCase();
      const text = `${itemName} ${itemDesc}`;
      if (q && !String(r.id).includes(q) && !text.includes(q)) return false;
      if (!cat.test(itemName, itemDesc)) return false;
      if (onlyAvailable && (r.item.Umur ?? 0) <= 0) return false;
      return true;
    });
  }, [records, searchQuery, category, onlyAvailable]);

  const newestId = records.length ? Math.max(...records.map((r) => r.id)) : -1;
  const activeOrdersCount = orders.filter((o) => o.status !== 'Selesai' && o.status !== 'Dibatalkan').length;
  const currentLevel = SPICE_LEVELS.find((l) => l.value === selectedSpicy) ?? SPICE_LEVELS[2];
  const slide = HERO_SLIDES[heroIdx];

  const inputCls =
    'w-full rounded-xl border border-[#f0dfd2] bg-white px-3.5 py-2.5 text-sm text-[#2b1d17] placeholder:text-[#bfaa9b] transition focus:border-[#e8461e] focus:outline-none focus:ring-2 focus:ring-[#e8461e]/20';
  const labelCls = 'mb-1 block text-xs font-semibold text-[#6f5b4f]';
  const cardCls = 'rounded-2xl bg-white shadow-[0_6px_20px_rgba(140,70,30,0.08)]';

  const iconBtn = (icon: keyof typeof ICONS, count: number, onClick: () => void, label: string) => (
    <button type="button" onClick={onClick} aria-label={label} className={`press relative grid h-11 w-11 place-items-center ${cardCls} text-[#2b1d17]`}>
      <Icon name={icon} />
      {count > 0 && (
        <span key={count} className="bump absolute -right-1 -top-1 grid h-5 min-w-5 place-items-center rounded-full bg-[#e8461e] px-1 text-[10px] font-bold text-white">
          {count}
        </span>
      )}
    </button>
  );

  const searchBox = (
    <div className="flex gap-2.5">
      <label className={`flex flex-1 items-center gap-2.5 px-3.5 ${cardCls}`}>
        <Icon name="search" className="h-[18px] w-[18px] text-[#8a776c]" />
        <input
          type="search"
          value={searchQuery}
          onChange={(e) => setSearchQuery(e.target.value)}
          placeholder="Cari mie, dimsum, atau es favoritmu..."
          className="min-w-0 flex-1 bg-transparent py-3 text-sm placeholder:text-[#bfaa9b] focus:outline-none"
          aria-label="Cari menu"
        />
      </label>
      <button
        type="button"
        onClick={() => setOnlyAvailable((v) => !v)}
        aria-pressed={onlyAvailable}
        title="Tampilkan yang masih tersedia saja"
        className={`press grid h-[46px] w-[46px] shrink-0 place-items-center rounded-2xl shadow-[0_6px_20px_rgba(140,70,30,0.08)] ${onlyAvailable ? 'bg-[#e8461e] text-white' : 'bg-white text-[#2b1d17]'}`}
      >
        <Icon name="sliders" />
      </button>
    </div>
  );

  return (
    <div className="app min-h-screen bg-[#fdf4ec] text-[#2b1d17]">
      <style>{GLOBAL_CSS}</style>

      {feedback && (
        <div className="pointer-events-none fixed inset-x-0 top-4 z-[60] flex justify-center px-4">
          <div role="status" className={`toast pointer-events-auto max-w-md rounded-2xl px-4 py-3 text-sm font-semibold text-white shadow-lg ${feedback.type === 'success' ? 'bg-[#2f9157]' : feedback.type === 'error' ? 'bg-[#d0342c]' : 'bg-[#2b1d17]'}`}>
            {feedback.message}
          </div>
        </div>
      )}

      {/* ===== HEADER LAPTOP ===== */}
      <header className="sticky top-0 z-40 hidden border-b border-[#f3e3d6] bg-[#fdf4ec]/90 backdrop-blur md:block">
        <div className="mx-auto flex max-w-7xl items-center gap-8 px-8 py-3.5">
          <button type="button" onClick={() => goTo('menu')} className="flex items-center gap-2.5">
            <span className="grid h-10 w-10 place-items-center rounded-xl bg-[#e8461e] text-xl">🍜</span>
            <span className="text-lg font-extrabold">Kedai Pedas &amp; Mie</span>
          </button>
          <nav className="flex items-center gap-1 text-sm font-semibold">
            {[
              { label: 'Menu', active: roleMode === 'user', onClick: () => goTo('menu') },
              { label: 'Antrean', active: false, onClick: () => goTo('pesanan') },
              { label: token ? 'Panel admin' : 'Admin', active: roleMode === 'admin', onClick: () => setRoleMode('admin') },
            ].map((l) => (
              <button key={l.label} type="button" onClick={l.onClick} className={`rounded-full px-4 py-2 transition ${l.active ? 'bg-[#2b1d17] text-white' : 'text-[#6f5b4f] hover:bg-white'}`}>
                {l.label}
              </button>
            ))}
          </nav>
          <div className="ml-auto w-full max-w-sm">{roleMode === 'user' && searchBox}</div>
          <div className="flex gap-3">
            {iconBtn('bell', activeOrdersCount, () => goTo('pesanan'), 'Antrean pesanan')}
            {iconBtn('bag', cartCount, () => goTo('keranjang'), 'Keranjang')}
          </div>
        </div>
      </header>

      {/* ===== HEADER HP ===== */}
      <header className="px-4 pb-2 pt-5 md:hidden">
        <div className="flex items-start justify-between gap-3">
          <div className="flex items-start gap-3">
            <span className="grid h-11 w-11 shrink-0 place-items-center rounded-2xl bg-white text-xl shadow-[0_6px_20px_rgba(140,70,30,0.08)]">🍜</span>
            <div>
              <p className="text-xs font-medium text-[#6f5b4f]">
                Hai, {customerName.trim() || 'Pencinta Pedas'} 👋
              </p>
              <p className="text-lg font-extrabold leading-tight">
                {roleMode === 'admin' ? 'Panel admin kedai' : userTab === 'keranjang' ? 'Keranjang kamu' : userTab === 'pesanan' ? 'Antrean pesanan' : <>Pedas. Gurih.<br />Bikin nagih.</>}
              </p>
            </div>
          </div>
          <div className="flex gap-2.5">
            {iconBtn('bell', activeOrdersCount, () => goTo('pesanan'), 'Antrean pesanan')}
            {iconBtn('bag', cartCount, () => goTo('keranjang'), 'Keranjang')}
          </div>
        </div>
        {roleMode === 'user' && userTab === 'menu' && <div className="mt-4">{searchBox}</div>}
        {!apiConnected && (
          <p className="mt-3 rounded-xl bg-[#fde3dc] px-3 py-2 text-xs font-semibold text-[#b02a1a]">Belum terhubung ke server. Pastikan FastAPI berjalan di {API_URL}.</p>
        )}
      </header>

      {roleMode === 'user' ? (
        <main className="mx-auto max-w-7xl px-4 pb-32 pt-3 md:px-8 md:pb-14 md:pt-8">
          <div className="md:grid md:grid-cols-12 md:gap-8">
            {/* ===== KOLOM MENU ===== */}
            <div id="sec-menu" className={`space-y-6 md:col-span-8 md:block ${userTab !== 'menu' ? 'hidden' : ''}`}>
              {/* Banner promo */}
              <section className="relative h-48 overflow-hidden rounded-3xl bg-gradient-to-br from-[#6e1409] via-[#a8240f] to-[#e8461e] text-white md:h-64">
                <div className="absolute -right-10 -top-16 h-56 w-56 rounded-full bg-white/10 md:h-80 md:w-80" />
                <div className="absolute -bottom-20 right-24 h-40 w-40 rounded-full bg-[#ffb347]/20" />
                <div key={heroIdx} className="relative flex h-full items-center justify-between gap-2 p-5 md:p-9">
                  <div className="hero-in max-w-[58%] md:max-w-[55%]">
                    <span className="inline-block rounded-md bg-white/15 px-2 py-0.5 text-[10px] font-extrabold uppercase tracking-wide md:text-xs">{slide.tag}</span>
                    <h2 className="mt-2 text-[22px] font-extrabold leading-[1.1] md:text-4xl">{slide.title}</h2>
                    <p className="mt-1.5 text-[11px] text-white/80 md:text-sm">{slide.sub}</p>
                    <button
                      type="button"
                      onClick={() => document.getElementById('menu-list')?.scrollIntoView({ behavior: 'smooth', block: 'start' })}
                      className="press mt-3 inline-flex items-center gap-2 rounded-full bg-[#e8461e] py-1.5 pl-4 pr-1.5 text-xs font-bold shadow-lg ring-1 ring-white/30 md:mt-5 md:text-sm"
                    >
                      Pesan sekarang
                      <span className="grid h-6 w-6 place-items-center rounded-full bg-white text-[#e8461e] md:h-7 md:w-7"><Icon name="arrow" className="h-3.5 w-3.5" /></span>
                    </button>
                  </div>
                  <div className="relative grid h-full flex-1 place-items-center">
                    <span className="hero-emoji text-[92px] drop-shadow-[0_12px_18px_rgba(0,0,0,0.35)] md:text-[150px]">{slide.big}</span>
                    <span className="float absolute right-0 top-1 text-3xl md:right-6 md:text-5xl">{slide.side[0]}</span>
                    <span className="float absolute bottom-2 left-1 text-2xl md:left-8 md:text-4xl" style={{ animationDelay: '1.2s' }}>{slide.side[1]}</span>
                  </div>
                </div>
                <div className="absolute bottom-3 left-1/2 flex -translate-x-1/2 gap-1.5">
                  {HERO_SLIDES.map((_, i) => (
                    <button key={i} type="button" aria-label={`Promo ${i + 1}`} onClick={() => setHeroIdx(i)} className={`h-1.5 rounded-full transition-all duration-300 ${i === heroIdx ? 'w-5 bg-white' : 'w-1.5 bg-white/50'}`} />
                  ))}
                </div>
              </section>

              {/* Kategori */}
              <section className="no-scrollbar -mx-4 flex gap-3 overflow-x-auto px-4 md:mx-0 md:gap-5 md:px-0">
                {CATEGORIES.map((c) => {
                  const active = category === c.id;
                  return (
                    <button key={c.id} type="button" onClick={() => setCategory(c.id)} className="press flex shrink-0 flex-col items-center gap-1.5">
                      <span className={`grid h-16 w-16 place-items-center rounded-full text-3xl transition md:h-20 md:w-20 md:text-4xl ${active ? 'bg-[#ffd9c2] ring-2 ring-[#e8461e]' : 'bg-white shadow-[0_6px_20px_rgba(140,70,30,0.08)]'}`}>
                        <span className={active ? 'pop' : ''} key={String(active)}>{c.emoji}</span>
                      </span>
                      <span className={`text-xs font-semibold ${active ? 'text-[#e8461e]' : 'text-[#6f5b4f]'}`}>{c.label}</span>
                    </button>
                  );
                })}
              </section>

              {/* Daftar menu */}
              <section id="menu-list" className="scroll-mt-24">
                <div className="mb-3 flex items-center justify-between">
                  <h2 className="text-base font-extrabold md:text-xl">
                    {category === 'semua' ? 'Menu pilihan' : CATEGORIES.find((c) => c.id === category)!.label}
                    <span className="ml-2 text-xs font-semibold text-[#8a776c]">{filteredRecords.length} menu</span>
                  </h2>
                  <button type="button" onClick={() => setShowAll((v) => !v)} className="flex items-center gap-1 text-xs font-bold text-[#e8461e] md:hidden">
                    {showAll ? 'Geser saja' : 'Lihat semua'} <Icon name="arrow" className="h-3.5 w-3.5" />
                  </button>
                </div>

                {filteredRecords.length === 0 ? (
                  <div className={`${cardCls} p-8 text-center text-sm text-[#8a776c]`}>
                    {!apiConnected ? 'Server belum menyala. Jalankan FastAPI lalu muat ulang halaman.' : searchQuery || category !== 'semua' || onlyAvailable ? 'Tidak ada menu yang cocok. Coba kata kunci atau kategori lain.' : 'Menu belum diisi. Tambahkan lewat panel admin.'}
                  </div>
                ) : (
                  <div className={`${showAll ? 'grid grid-cols-2 gap-3' : 'no-scrollbar -mx-4 flex snap-x gap-3 overflow-x-auto px-4 pb-3'} md:mx-0 md:grid md:grid-cols-3 md:gap-5 md:overflow-visible md:px-0 md:pb-0`}>
                    {filteredRecords.map((rec, i) => {
                      const stok = rec.item.Umur ?? 0;
                      const habis = stok <= 0;
                      const added = flashId === rec.id;
                      const fav = favorites.includes(rec.id);
                      const badge = habis
                        ? { text: 'Habis', cls: 'bg-[#6f5b4f] text-white' }
                        : stok <= 5
                        ? { text: 'Sisa sedikit', cls: 'bg-[#ffc233] text-[#4a2a00]' }
                        : rec.id === newestId
                        ? { text: 'Baru', cls: 'bg-[#e8461e] text-white' }
                        : null;
                      return (
                        <article
                          key={rec.id}
                          className={`card-in group flex flex-col p-2.5 md:p-3 ${cardCls} ${showAll ? '' : 'w-[46%] shrink-0 snap-start'} md:w-auto ${habis ? 'opacity-60' : ''}`}
                          style={{ animationDelay: `${Math.min(i, 8) * 60}ms` }}
                        >
                          <div className="relative grid aspect-[4/3] place-items-center overflow-hidden rounded-xl bg-gradient-to-br from-[#fff1e6] to-[#ffdcc6]">
                            <ProductThumb
                              item={rec.item}
                              imgClassName="h-full w-full object-cover transition-transform duration-300 group-hover:scale-105"
                              fallbackClassName="text-5xl transition-transform duration-300 group-hover:-rotate-6 group-hover:scale-110 md:text-7xl"
                            />
                            {badge && <span className={`absolute left-2 top-2 rounded-md px-1.5 py-0.5 text-[10px] font-extrabold shadow-sm ${badge.cls}`}>{badge.text}</span>}
                            <button
                              type="button"
                              onClick={() => setFavorites((f) => (fav ? f.filter((x) => x !== rec.id) : [...f, rec.id]))}
                              aria-label={fav ? 'Hapus dari favorit' : 'Tambah ke favorit'}
                              className={`press absolute right-2 top-2 grid h-7 w-7 place-items-center rounded-full bg-white/90 shadow-sm ${fav ? 'text-[#e8461e]' : 'text-[#8a776c]'}`}
                            >
                              <span key={String(fav)} className={fav ? 'pop' : ''}><Icon name="heart" className="h-4 w-4" filled={fav} /></span>
                            </button>
                          </div>
                          <div className="flex flex-1 flex-col px-0.5 pt-2.5">
                            <h3 className="line-clamp-1 text-[13px] font-bold md:text-[15px]">{rec.item.name ?? 'Menu'}</h3>
                            <p className="line-clamp-1 text-[11px] text-[#8a776c] md:text-xs">{rec.item.description || 'Menu andalan kedai'}</p>
                            <p className={`mt-1 text-[11px] font-semibold ${habis ? 'text-[#d0342c]' : 'text-[#2f9157]'}`}>{habis ? 'Stok habis' : `Sisa ${stok} porsi`}</p>
                            <div className="mt-auto flex items-center justify-between pt-2">
                              <span className="text-sm font-extrabold md:text-base">{formatRupiah(rec.item.price)}</span>
                              <button
                                type="button"
                                disabled={habis}
                                onClick={() => handleAddToCart(rec)}
                                aria-label={`Tambah ${rec.item.name ?? 'menu'}`}
                                className={`press grid h-8 w-8 place-items-center rounded-full text-white disabled:bg-[#e9ddd3] md:h-9 md:w-9 ${added ? 'bg-[#2f9157]' : 'bg-[#e8461e] hover:bg-[#c4341a]'}`}
                              >
                                <span key={String(added)} className={added ? 'pop' : ''}><Icon name={added ? 'check' : 'plus'} className="h-4 w-4" /></span>
                              </button>
                            </div>
                          </div>
                        </article>
                      );
                    })}
                  </div>
                )}
              </section>

              {/* Banner level pedas */}
              <section className="relative overflow-hidden rounded-3xl bg-gradient-to-r from-[#fff3e8] to-[#ffd3b8] p-4 md:p-6">
                <div className="pr-24 md:pr-36">
                  <p className="text-xs font-bold text-[#e8461e]">Level pedas 🔥</p>
                  <h3 className="mt-0.5 text-xl font-extrabold leading-tight md:text-2xl">Berani level berapa?</h3>
                  <p className="mt-1 text-[11px] text-[#6f5b4f] md:text-xs">Dipakai untuk setiap menu yang kamu tambahkan.</p>
                </div>
                <div className="absolute right-4 top-4 grid h-20 w-20 place-items-center rounded-full bg-gradient-to-br from-[#e8461e] to-[#8f1d12] text-white shadow-lg md:right-6 md:h-28 md:w-28">
                  <span key={currentLevel.n} className="pop text-center leading-none">
                    <span className="block text-[10px] font-bold opacity-80 md:text-xs">LEVEL</span>
                    <span className="text-3xl font-extrabold md:text-5xl">{currentLevel.n}</span>
                  </span>
                </div>
                <div className="mt-4 flex flex-wrap gap-2">
                  {SPICE_LEVELS.map((l) => (
                    <button
                      key={l.value}
                      type="button"
                      aria-pressed={selectedSpicy === l.value}
                      onClick={() => setSelectedSpicy(l.value)}
                      className={`press rounded-full px-3.5 py-1.5 text-xs font-bold ${selectedSpicy === l.value ? 'bg-[#2b1d17] text-white' : 'bg-white/80 text-[#6f5b4f] hover:bg-white'}`}
                    >
                      {l.n === 0 ? 'Tidak pedas' : `Lv ${l.n}`}
                    </button>
                  ))}
                </div>
                <input type="text" value={orderNote} onChange={(e) => setOrderNote(e.target.value)} placeholder="Catatan untuk dapur, misalnya pangsit dipisah" className={`${inputCls} mt-3 bg-white/90`} />
              </section>
            </div>

            {/* ===== SIDEBAR: KERANJANG + ANTREAN ===== */}
            <aside className="space-y-6 md:col-span-4 md:sticky md:top-24 md:self-start">
              <section id="sec-keranjang" className={`scroll-mt-24 p-5 md:block ${cardCls} ${userTab !== 'keranjang' ? 'hidden' : ''}`}>
                <div className="mb-4 flex items-center justify-between">
                  <h2 className="text-base font-extrabold">Keranjang ({cartCount})</h2>
                  {cart.length > 0 && (
                    <button type="button" onClick={() => setCart([])} className="text-xs font-bold text-[#8a776c] hover:text-[#d0342c]">Kosongkan</button>
                  )}
                </div>

                {cart.length === 0 ? (
                  <div className="py-6 text-center">
                    <span className="float inline-block text-5xl">🛍️</span>
                    <p className="mt-2 text-sm text-[#8a776c]">Keranjang masih kosong. Tekan + di menu untuk menambahkan.</p>
                  </div>
                ) : (
                  <ul className="max-h-80 space-y-3 overflow-y-auto pr-1">
                    {cart.map((entry, idx) => (
                      <li key={`${entry.record.id}-${entry.spicyLevel}-${entry.note}`} className="slide-in flex items-center gap-3">
                        <span className="grid h-14 w-14 shrink-0 place-items-center overflow-hidden rounded-xl bg-[#fff1e6] text-3xl">
                          <ProductThumb
                            item={entry.record.item}
                            imgClassName="h-full w-full object-cover"
                            fallbackClassName="text-3xl"
                          />
                        </span>
                        <div className="min-w-0 flex-1">
                          <p className="truncate text-sm font-bold">{entry.record.item.name}</p>
                          <p className="truncate text-[11px] text-[#e8461e]">{entry.spicyLevel}{entry.note ? `, ${entry.note}` : ''}</p>
                          <p className="text-sm font-extrabold">{formatRupiah((entry.record.item.price ?? 0) * entry.qty)}</p>
                        </div>
                        <div className="flex items-center gap-1.5 rounded-full bg-[#fdf4ec] p-1">
                          <button type="button" onClick={() => handleUpdateCartQty(idx, -1)} aria-label="Kurangi" className="press grid h-7 w-7 place-items-center rounded-full bg-white"><Icon name="minus" className="h-3.5 w-3.5" /></button>
                          <span key={entry.qty} className="pop w-5 text-center text-sm font-bold">{entry.qty}</span>
                          <button type="button" onClick={() => handleUpdateCartQty(idx, 1)} aria-label="Tambah" className="press grid h-7 w-7 place-items-center rounded-full bg-[#e8461e] text-white"><Icon name="plus" className="h-3.5 w-3.5" /></button>
                        </div>
                      </li>
                    ))}
                  </ul>
                )}

                <form onSubmit={handleCheckoutOrder} className="mt-5 space-y-3 border-t border-dashed border-[#f0dfd2] pt-4">
                  <div className="grid grid-cols-2 gap-3">
                    <div>
                      <label className={labelCls} htmlFor="cust">Nama</label>
                      <input id="cust" type="text" value={customerName} onChange={(e) => setCustomerName(e.target.value)} placeholder="Yoga" className={inputCls} />
                    </div>
                    <div>
                      <label className={labelCls} htmlFor="table">Meja</label>
                      <select id="table" value={tableOrType} onChange={(e) => setTableOrType(e.target.value)} className={inputCls}>
                        {TABLE_OPTIONS.map((t) => <option key={t} value={t}>{t}</option>)}
                      </select>
                    </div>
                  </div>
                  <div className="flex items-baseline justify-between">
                    <span className="text-sm text-[#6f5b4f]">Total bayar</span>
                    <span key={cartTotal} className="pop text-xl font-extrabold text-[#e8461e]">{formatRupiah(cartTotal)}</span>
                  </div>
                  <button type="submit" disabled={busy || cart.length === 0} className="press w-full rounded-full bg-[#e8461e] py-3.5 text-sm font-bold text-white shadow-[0_8px_20px_rgba(232,70,30,0.35)] hover:bg-[#c4341a] disabled:bg-[#e9ddd3] disabled:shadow-none">
                    {busy ? 'Mengirim ke dapur...' : 'Pesan sekarang'}
                  </button>
                </form>
              </section>

              <section id="sec-pesanan" className={`scroll-mt-24 p-5 md:block ${cardCls} ${userTab !== 'pesanan' ? 'hidden' : ''}`}>
                <div className="mb-4 flex items-center justify-between">
                  <h2 className="text-base font-extrabold">Antrean ({orders.length})</h2>
                  <button type="button" onClick={syncFromBackend} className="text-xs font-bold text-[#e8461e]">Muat ulang</button>
                </div>
                {orders.length === 0 ? (
                  <p className="py-4 text-center text-sm text-[#8a776c]">Belum ada pesanan hari ini.</p>
                ) : (
                  <ul className="max-h-[26rem] space-y-3 overflow-y-auto pr-1">
                    {orders.map((ord) => (
                      <li key={ord.orderId} className={`space-y-2.5 rounded-xl p-3.5 ${lastCreatedOrder?.orderId === ord.orderId ? 'bg-[#fff1e6] ring-1 ring-[#e8461e]/40' : 'bg-[#fdf8f4]'}`}>
                        <div className="flex items-center justify-between gap-2">
                          <span className="text-sm font-extrabold">{ord.orderId}</span>
                          <span className="text-[11px] text-[#8a776c]">{ord.createdAt}</span>
                        </div>
                        <StatusTrack status={ord.status} />
                        <p className="line-clamp-2 text-xs text-[#6f5b4f]">
                          {ord.customerName}, {ord.tableOrType}: {ord.items.map((it) => `${it.qty}× ${it.name}`).join(', ')}
                        </p>
                      </li>
                    ))}
                  </ul>
                )}
              </section>
            </aside>
          </div>
        </main>
      ) : (
        /* ===== ADMIN ===== */
        <main className="mx-auto max-w-7xl px-4 pb-28 pt-3 md:px-8 md:pb-14 md:pt-8">
          {!token ? (
            <section className={`mx-auto mt-6 max-w-sm p-6 ${cardCls}`}>
              <span className="grid h-12 w-12 place-items-center rounded-2xl bg-[#fff1e6] text-[#e8461e]"><Icon name="shield" /></span>
              <h2 className="mt-4 text-xl font-extrabold">Masuk sebagai admin</h2>
              <p className="mt-1 text-sm text-[#8a776c]">Untuk mengubah menu dan status pesanan.</p>
              <form onSubmit={handleLogin} className="mt-5 space-y-3">
                <div>
                  <label className={labelCls} htmlFor="u">Username</label>
                  <input id="u" type="text" value={username} onChange={(e) => setUsername(e.target.value)} className={inputCls} required />
                </div>
                <div>
                  <label className={labelCls} htmlFor="p">Password</label>
                  <input id="p" type="password" value={password} onChange={(e) => setPassword(e.target.value)} className={inputCls} required />
                </div>
                <button type="submit" disabled={authLoading} className="press w-full rounded-full bg-[#e8461e] py-3 text-sm font-bold text-white hover:bg-[#c4341a] disabled:opacity-50">
                  {authLoading ? 'Memeriksa...' : 'Masuk'}
                </button>
              </form>
            </section>
          ) : (
            <div className="space-y-6">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div className="no-scrollbar flex gap-2 overflow-x-auto">
                  {(
                    [
                      { id: 'pesanan', label: `Pesanan (${orders.length})` },
                      { id: 'produk', label: `Menu (${records.length})` },
                      { id: 'json', label: 'Data mentah' },
                    ] as const
                  ).map((t) => (
                    <button key={t.id} type="button" onClick={() => setAdminTab(t.id)} className={`press shrink-0 rounded-full px-4 py-2 text-sm font-bold ${adminTab === t.id ? 'bg-[#e8461e] text-white' : 'bg-white text-[#6f5b4f]'}`}>
                      {t.label}
                    </button>
                  ))}
                </div>
                <button type="button" onClick={handleLogout} className="flex items-center gap-1.5 text-sm font-semibold text-[#8a776c] hover:text-[#d0342c]">
                  <Icon name="logout" className="h-4 w-4" /> Keluar ({loggedInUser || 'admin'})
                </button>
              </div>

              <dl className="grid grid-cols-2 gap-3 md:grid-cols-4">
                {[
                  { label: 'Menu aktif', value: String(records.length), emoji: '🍜' },
                  { label: 'Sedang diproses', value: String(activeOrdersCount), emoji: '🔥' },
                  { label: 'Selesai', value: String(orders.filter((o) => o.status === 'Selesai').length), emoji: '✅' },
                  { label: 'Pendapatan', value: formatRupiah(orders.filter((o) => o.status !== 'Dibatalkan').reduce((a, o) => a + o.totalPrice, 0)), emoji: '💰' },
                ].map((s, i) => (
                  <div key={s.label} className={`card-in p-4 ${cardCls}`} style={{ animationDelay: `${i * 70}ms` }}>
                    <dt className="flex items-center gap-2 text-xs font-semibold text-[#8a776c]"><span>{s.emoji}</span>{s.label}</dt>
                    <dd className="mt-1 truncate text-xl font-extrabold md:text-2xl">{s.value}</dd>
                  </div>
                ))}
              </dl>

              {adminTab === 'pesanan' &&
                (orders.length === 0 ? (
                  <div className={`p-8 text-center text-sm text-[#8a776c] ${cardCls}`}>Belum ada pesanan masuk. Pesanan pelanggan akan muncul di sini.</div>
                ) : (
                  <div className="grid grid-cols-1 gap-4 md:grid-cols-2 lg:grid-cols-3">
                    {orders.map((ord, i) => (
                      <article key={ord.orderId} className={`card-in space-y-4 p-5 ${cardCls}`} style={{ animationDelay: `${Math.min(i, 8) * 50}ms` }}>
                        <div className="flex items-start justify-between gap-3">
                          <div>
                            <p className="text-lg font-extrabold">{ord.orderId}</p>
                            <p className="text-xs text-[#8a776c]">{ord.customerName}, {ord.tableOrType}, {ord.createdAt}</p>
                          </div>
                          <p className="font-extrabold text-[#e8461e]">{formatRupiah(ord.totalPrice)}</p>
                        </div>
                        <ul className="space-y-1.5 rounded-xl bg-[#fdf8f4] p-3 text-sm">
                          {ord.items.map((it, idx) => (
                            <li key={idx} className="flex justify-between gap-3">
                              <span>
                                <b>{it.qty}×</b> {it.name} <span className="text-xs text-[#e8461e]">{it.spicyLevel}</span>
                                {it.note && <span className="block text-xs text-[#8a776c]">Catatan: {it.note}</span>}
                              </span>
                              <span className="text-[#6f5b4f]">{formatRupiah(it.price * it.qty)}</span>
                            </li>
                          ))}
                        </ul>
                        <StatusTrack status={ord.status} />
                        <div className="flex flex-wrap gap-1.5">
                          {ORDER_STATUSES.map((st) => (
                            <button
                              key={st}
                              type="button"
                              disabled={busy || ord.status === st}
                              onClick={() => handleUpdateOrderStatus(ord.orderId, st)}
                              className={`press rounded-full px-3 py-1.5 text-[11px] font-bold ${
                                ord.status === st
                                  ? st === 'Dibatalkan' ? 'bg-[#d0342c] text-white' : 'bg-[#2b1d17] text-white'
                                  : st === 'Dibatalkan' ? 'bg-[#fde3dc] text-[#d0342c]' : 'bg-[#fdf4ec] text-[#6f5b4f] hover:bg-[#ffe6d6]'
                              }`}
                            >
                              {st}
                            </button>
                          ))}
                        </div>
                      </article>
                    ))}
                  </div>
                ))}

              {adminTab === 'produk' && (
                <div className="grid grid-cols-1 items-start gap-6 md:grid-cols-12">
                  <form onSubmit={handleSaveMenuAuto} className={`space-y-4 p-5 md:sticky md:top-24 md:col-span-5 ${cardCls}`}>
                    <div className="flex items-center justify-between">
                      <h2 className="text-lg font-extrabold">{records.some((r) => r.id === Number(targetId)) ? 'Ubah menu' : 'Menu baru'}</h2>
                      <button type="button" onClick={prepareNewProductForm} className="text-xs font-bold text-[#e8461e]">Kosongkan form</button>
                    </div>
                    <div className="flex items-end gap-2">
                      <div className="flex-1">
                        <label className={labelCls} htmlFor="pid">ID</label>
                        <input id="pid" type="number" min={1} value={targetId} onChange={(e) => setTargetId(e.target.value)} className={inputCls} required />
                      </div>
                      <button type="button" disabled={busy} onClick={() => handleGetItem()} className="press rounded-xl bg-[#fdf4ec] px-4 py-2.5 text-sm font-bold text-[#e8461e]">Muat</button>
                    </div>
                    <div>
                      <label className={labelCls} htmlFor="pname">Nama</label>
                      <input id="pname" type="text" value={name} onChange={(e) => setName(e.target.value)} placeholder="Mi Hompimpa Lv. 3" className={inputCls} required />
                    </div>
                    <div className="grid grid-cols-2 gap-3">
                      <div>
                        <label className={labelCls} htmlFor="pstock">Stok porsi</label>
                        <input id="pstock" type="number" value={umur} onChange={(e) => setUmur(e.target.value)} placeholder="40" className={inputCls} />
                      </div>
                      <div>
                        <label className={labelCls} htmlFor="pprice">Harga (Rp)</label>
                        <input id="pprice" type="number" step="any" value={price} onChange={(e) => setPrice(e.target.value)} placeholder="12000" className={inputCls} />
                      </div>
                    </div>
                    <div>
                      <label className={labelCls} htmlFor="pdesc">Deskripsi atau topping</label>
                      <input id="pdesc" type="text" value={description} onChange={(e) => setDescription(e.target.value)} placeholder="Ayam cincang, pangsit goreng" className={inputCls} />
                    </div>
                    <button type="submit" disabled={busy} className="press w-full rounded-full bg-[#e8461e] py-3 text-sm font-bold text-white hover:bg-[#c4341a] disabled:opacity-50">
                      {busy ? 'Menyimpan...' : records.some((r) => r.id === Number(targetId)) ? `Simpan perubahan #${targetId}` : `Tambah menu #${targetId}`}
                    </button>
                  </form>

                  <ul className={`divide-y divide-[#f5e9df] overflow-hidden md:col-span-7 ${cardCls}`}>
                    {records.length === 0 && <li className="p-6 text-sm text-[#8a776c]">Belum ada menu. Isi form untuk menambahkan yang pertama.</li>}
                    {records.map((rec) => (
                      <li key={rec.id} className={`flex items-center gap-3 px-4 py-3 transition-colors ${rec.id === selectedId ? 'bg-[#fff1e6]' : ''}`}>
                        <span className="grid h-11 w-11 shrink-0 place-items-center overflow-hidden rounded-xl bg-[#fdf4ec] text-2xl">
                          <ProductThumb
                            item={rec.item}
                            imgClassName="h-full w-full object-cover"
                            fallbackClassName="text-2xl"
                          />
                        </span>
                        <div className="min-w-0 flex-1">
                          <p className="truncate text-sm font-bold">#{rec.id} {rec.item.name ?? '-'}</p>
                          <p className="text-xs text-[#8a776c]">{formatRupiah(rec.item.price)}, stok {rec.item.Umur ?? 0}</p>
                        </div>
                        <button type="button" onClick={() => fillFormFromItem(rec.id, rec.item)} className="press rounded-full bg-[#fdf4ec] px-3 py-1.5 text-xs font-bold">Ubah</button>
                        {confirmDeleteId === rec.id ? (
                          <button type="button" disabled={busy} onClick={() => handleDeleteItem(rec.id)} onBlur={() => setConfirmDeleteId(null)} className="press pop rounded-full bg-[#d0342c] px-3 py-1.5 text-xs font-bold text-white">Yakin hapus?</button>
                        ) : (
                          <button type="button" onClick={() => setConfirmDeleteId(rec.id)} className="press rounded-full px-3 py-1.5 text-xs font-bold text-[#d0342c] hover:bg-[#fde3dc]">Hapus</button>
                        )}
                      </li>
                    ))}
                  </ul>
                </div>
              )}

              {adminTab === 'json' && (
                <section className="space-y-2">
                  <p className="text-sm text-[#8a776c]">{selectedId !== null ? `Data menu #${selectedId}` : 'Semua menu'}</p>
                  <pre className="overflow-x-auto rounded-2xl bg-[#2b1d17] p-4 text-xs leading-relaxed text-[#f6e7dc]">{JSON.stringify(selectedItem ?? records, null, 2)}</pre>
                </section>
              )}
            </div>
          )}
        </main>
      )}

      {/* ===== POPUP PESANAN BERHASIL ===== */}
      {showSuccess && lastCreatedOrder && (
        <div className="fade-in fixed inset-0 z-50 flex items-end justify-center bg-black/40 md:items-center" onClick={() => setShowSuccess(false)}>
          <div role="dialog" aria-modal="true" onClick={(e) => e.stopPropagation()} className="sheet-up w-full max-w-md rounded-t-3xl bg-white p-6 pb-8 text-center md:rounded-3xl">
            <span className="pop mx-auto grid h-16 w-16 place-items-center rounded-full bg-[#2f9157] text-white"><Icon name="check" className="h-8 w-8" /></span>
            <h3 className="mt-4 text-lg font-extrabold">Pesanan diterima!</h3>
            <p className="text-sm text-[#8a776c]">Sebutkan nomor ini saat mengambil pesanan.</p>
            <p className="stamp mt-4 rounded-2xl border-2 border-dashed border-[#e8461e] px-6 py-2 text-4xl font-extrabold text-[#e8461e]">{lastCreatedOrder.orderId}</p>
            <p className="mt-4 text-sm text-[#6f5b4f]">
              {lastCreatedOrder.customerName}, {lastCreatedOrder.tableOrType}. Total <b className="text-[#2b1d17]">{formatRupiah(lastCreatedOrder.totalPrice)}</b>
            </p>
            <div className="mt-6 grid grid-cols-2 gap-3">
              <button type="button" onClick={() => setShowSuccess(false)} className="press rounded-full bg-[#fdf4ec] py-3 text-sm font-bold">Pesan lagi</button>
              <button type="button" onClick={() => { setShowSuccess(false); goTo('pesanan'); }} className="press rounded-full bg-[#e8461e] py-3 text-sm font-bold text-white">Lihat antrean</button>
            </div>
          </div>
        </div>
      )}

      {/* ===== NAVIGASI BAWAH HP ===== */}
      <nav className="fixed inset-x-0 bottom-0 z-40 md:hidden">
        <div className="mx-auto max-w-md rounded-t-[28px] bg-white px-2 pb-[max(env(safe-area-inset-bottom),6px)] shadow-[0_-8px_28px_rgba(140,70,30,0.12)]">
          {roleMode === 'user' ? (
            <ul className="grid grid-cols-5 items-end">
              {[
                { key: 'home', label: 'Beranda', icon: 'home' as const, active: userTab === 'menu', onClick: () => goTo('menu') },
                { key: 'menu', label: 'Menu', icon: 'grid' as const, active: false, onClick: () => { goTo('menu'); setTimeout(() => document.getElementById('menu-list')?.scrollIntoView({ behavior: 'smooth' }), 80); } },
                { key: 'cart' },
                { key: 'queue', label: 'Antrean', icon: 'receipt' as const, active: userTab === 'pesanan', onClick: () => goTo('pesanan') },
                { key: 'admin', label: 'Admin', icon: 'shield' as const, active: false, onClick: () => setRoleMode('admin') },
              ].map((t) =>
                t.key === 'cart' ? (
                  <li key="cart" className="flex flex-col items-center pb-2">
                    <button
                      type="button"
                      onClick={() => goTo('keranjang')}
                      aria-label="Keranjang"
                      className={`press relative -mt-7 grid h-16 w-16 place-items-center rounded-full border-4 border-[#fdf4ec] bg-[#e8461e] text-white shadow-[0_8px_20px_rgba(232,70,30,0.4)] ${cartCount > 0 ? 'ring-pulse' : ''}`}
                    >
                      <Icon name="bag" className="h-6 w-6" />
                      {cartCount > 0 && <span key={cartCount} className="bump absolute -right-0.5 -top-0.5 grid h-5 min-w-5 place-items-center rounded-full bg-[#2b1d17] px-1 text-[10px] font-bold">{cartCount}</span>}
                    </button>
                    <span className={`mt-1 text-[11px] font-semibold ${userTab === 'keranjang' ? 'text-[#e8461e]' : 'text-[#a8968a]'}`}>Keranjang</span>
                  </li>
                ) : (
                  <li key={t.key}>
                    <button type="button" onClick={t.onClick} className={`flex w-full flex-col items-center gap-1 py-3 text-[11px] font-semibold transition-colors ${t.active ? 'text-[#e8461e]' : 'text-[#a8968a]'}`}>
                      <Icon name={t.icon!} className="h-[22px] w-[22px]" />
                      {t.label}
                    </button>
                  </li>
                )
              )}
            </ul>
          ) : (
            <ul className="grid grid-cols-4">
              {(
                [
                  { id: 'pesanan', label: 'Pesanan', icon: 'receipt' },
                  { id: 'produk', label: 'Menu', icon: 'grid' },
                  { id: 'json', label: 'Data', icon: 'sliders' },
                ] as const
              ).map((t) => (
                <li key={t.id}>
                  <button type="button" onClick={() => setAdminTab(t.id)} className={`flex w-full flex-col items-center gap-1 py-3 text-[11px] font-semibold ${adminTab === t.id && token ? 'text-[#e8461e]' : 'text-[#a8968a]'}`}>
                    <Icon name={t.icon} className="h-[22px] w-[22px]" />
                    {t.label}
                  </button>
                </li>
              ))}
              <li>
                <button type="button" onClick={() => goTo('menu')} className="flex w-full flex-col items-center gap-1 py-3 text-[11px] font-semibold text-[#a8968a]">
                  <Icon name="home" className="h-[22px] w-[22px]" />
                  Toko
                </button>
              </li>
            </ul>
          )}
        </div>
      </nav>
    </div>
  );
}
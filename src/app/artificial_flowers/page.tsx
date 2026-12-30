'use client';
import { useState, useEffect, useCallback, useMemo } from 'react';
import { useRouter } from 'next/navigation';
import Link from 'next/link';
import { usePresetProduct } from '@/hooks/usePresetProduct';
import { ToastProvider, useToast } from '@/components/Toast';
import dynamic from 'next/dynamic';
import { getMinDateTimeFromBadge, buildDeliveryHelperText, getDeliveryAdvanceWarningText, getMinDeliveryTime } from '@/components/DateTimePicker';
import StoreClosedNotice from '@/components/StoreClosedNotice';
import { useStoreHours } from '@/hooks/useStoreHours';
import { STORE_CLOSED_TOAST } from '@/lib/storeHours';
import { syncUserCartItems } from '@/lib/userActivity';

const DatePicker = dynamic(() => import('@/components/DateTimePicker').then((mod) => mod.DatePicker), { ssr: false });
const TimePicker = dynamic(() => import('@/components/DateTimePicker').then((mod) => mod.TimePicker), { ssr: false });

const STORAGE_KEY = 'bear_flower_artificial_v1';
const CART_KEY = 'bear_flower_cart';
const DELIVERY_FEE = 10;

const MESSAGE_CARD_VARIANTS = [
  { id: 'valentine_1', label: "Happy Valentine's day 1" },
  { id: 'valentine_2', label: "Happy Valentine's day 2" },
  { id: 'valentine_3', label: "Happy Valentine's day 3" },
  { id: 'anniversary_1', label: 'Happy Anniversary 1' },
  { id: 'anniversary_2', label: 'Happy Anniversary 2' },
  { id: 'birthday', label: 'Happy Birthday' },
  { id: 'congratulation', label: 'CONGRATULATION' },
];

interface ArtificialState {
  customerName: string;
  customerLineId: string;
  deliveryMethod: 'delivery' | 'pickup';
  customerAddress: string;
  deliveryDate: string;
  deliveryTime: string;
  additionalNote: string;
  productCoverImage: string;
  selectedCard: string | null;
  selectedMessageCardVariant: string | null;
  selectedStick: boolean;
  selectedDiamondFlower: boolean;
  selectedDiamondLetter: boolean;
}

const initialState: ArtificialState = {
  customerName: '',
  customerLineId: '',
  deliveryMethod: 'delivery',
  customerAddress: '',
  deliveryDate: '',
  deliveryTime: '',
  additionalNote: '',
  productCoverImage: '',
  selectedCard: null,
  selectedMessageCardVariant: null,
  selectedStick: false,
  selectedDiamondFlower: false,
  selectedDiamondLetter: false,
};

function ArtificialFlowersContent() {
  const router = useRouter();
  const { showToast } = useToast();
  const { presetProduct, isLoading, error } = usePresetProduct();
  const { isClosed: isStoreClosedNow, toast: storeClosedToast } = useStoreHours();

  const [state, setState] = useState<ArtificialState>(initialState);
  const [isHydrated, setIsHydrated] = useState(false);
  const [openDecorationDropdown, setOpenDecorationDropdown] = useState<string | null>(null);
  const [isProductImageOpen, setIsProductImageOpen] = useState(false);

  const shareProduct = useCallback(async () => {
    const shareData = {
      title: presetProduct?.name || 'Bear has flower',
      text: presetProduct?.description || 'ดูสินค้าจาก Bear has flower',
      url: window.location.href,
    };
    if (navigator.share) {
      await navigator.share(shareData).catch(() => undefined);
      return;
    }
    await navigator.clipboard?.writeText(window.location.href);
    showToast('คัดลอกลิงก์สินค้าแล้ว');
  }, [presetProduct, showToast]);

  // Load saved state after hydration to prevent mismatch
  useEffect(() => {
    if (typeof window === 'undefined') return;
    try {
      const urlParams = new URLSearchParams(window.location.search);
      const isEditMode = urlParams.get('edit') === 'true';
      const editingId = window.localStorage.getItem('editing_cart_id');
      let source: any = null;

      if (isEditMode && editingId) {
        const cartRaw = window.localStorage.getItem(CART_KEY);
        if (cartRaw) {
          const cart = JSON.parse(cartRaw);
          const item = Array.isArray(cart) ? cart.find((i: any) => i.id === editingId) : null;
          if (item?.config) source = item.config;
        }
      }

      if (!source) {
        const saved = window.localStorage.getItem(STORAGE_KEY);
        if (saved) source = JSON.parse(saved);
      }

      if (source) {
        setState({
          customerName: source.customerName || '',
          customerLineId: source.customerLineId || source.customerPhone || '',
          deliveryMethod: source.deliveryMethod === 'pickup' ? 'pickup' : 'delivery',
          customerAddress: source.customerAddress === 'รับเองที่ นก8A' ? '' : (source.customerAddress || ''),
          deliveryDate: source.deliveryDate || '',
          deliveryTime: source.deliveryTime || '',
          additionalNote: source.additionalNote || '',
          productCoverImage: source.productCoverImage || '',
          selectedCard: source.selectedCard || null,
          selectedMessageCardVariant: source.selectedMessageCardVariant || null,
          selectedStick: source.selectedStick || false,
          selectedDiamondFlower: source.selectedDiamondFlower || false,
          selectedDiamondLetter: source.selectedDiamondLetter || false,
        });
      }
    } catch (err) {
      console.error('Failed to parse saved state', err);
    } finally {
      setIsHydrated(true);
    }
  }, []);

  const basePrice = useMemo(() => presetProduct?.price || 0, [presetProduct]);
  const isPresetReadyToShip = useMemo(() => Boolean(presetProduct?.readyToShip), [presetProduct]);

  const totalPrice = useMemo(() => {
    let total = basePrice;
    if (state.selectedCard === 'message_card') {
      total += 5;
    }
    if (state.selectedStick) {
      total += 5;
    }
    if (state.deliveryMethod === 'delivery') {
      total += DELIVERY_FEE;
    }
    return total;
  }, [basePrice, state.selectedCard, state.selectedStick, state.deliveryMethod]);

  // Save state to localStorage whenever it changes
  useEffect(() => {
    if (typeof window === 'undefined' || !isHydrated) return;
    try {
      window.localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
    } catch (e) {
      console.error('Failed to save state', e);
    }
  }, [state, isHydrated]);

  // Show toast messages for preset loading states
  useEffect(() => {
    if (isLoading) {
      showToast('กำลังโหลดแบบสินค้าสำเร็จรูป...');
    }
  }, [isLoading, showToast]);

  useEffect(() => {
    if (error) {
      showToast(error);
    }
  }, [error, showToast]);

  useEffect(() => {
    if (presetProduct && !isLoading) {
      // Check stock for ready-to-ship products
      if (presetProduct.readyToShip && Number(presetProduct.stockQuantity || 0) <= 0) {
        showToast('สินค้าหมดชั่วคราว');
        const t = setTimeout(() => router.push('/'), 900);
        return () => clearTimeout(t);
      }
      showToast('โหลดแบบสินค้าสำเร็จรูปเสร็จสิ้น!');
    }
  }, [presetProduct, isLoading, showToast, router]);

  // Check for order success toast from sessionStorage
  useEffect(() => {
    if (typeof window === 'undefined') return;
    if (sessionStorage.getItem('order_success_toast')) {
      sessionStorage.removeItem('order_success_toast');
      const t = setTimeout(() => showToast('เพิ่มลงตะกร้าเรียบร้อยแล้ว!'), 300);
      return () => clearTimeout(t);
    }
  }, [showToast]);

  // Validate delivery date - reset only if it's before today
  useEffect(() => {
    const minAllowedDate = getTodayStr();
    if (state.deliveryDate && state.deliveryDate < minAllowedDate) {
      setState(prev => ({ ...prev, deliveryDate: '', deliveryTime: '' }));
    }
  }, [state.deliveryDate]);

  const updateField = useCallback((field: keyof ArtificialState, value: string) => {
    setState(prev => ({ ...prev, [field]: value }));
  }, []);

  const handleDeliveryDateChange = useCallback((dateStr: string) => {
    setState(prev => ({ ...prev, deliveryDate: dateStr, deliveryTime: '' }));
  }, []);

  const handleDeliveryTimeChange = useCallback((timeStr: string) => {
    setState(prev => ({ ...prev, deliveryTime: timeStr }));
  }, []);

  const handleCardSelect = useCallback((cardId: string) => {
    setState(prev => {
      if (prev.selectedCard === cardId) {
        // Deselect
        setOpenDecorationDropdown(null);
        return { ...prev, selectedCard: null, selectedMessageCardVariant: null };
      }
      // Select
      if (cardId === 'message_card') {
        setOpenDecorationDropdown('message_card');
        return { ...prev, selectedCard: cardId, selectedMessageCardVariant: prev.selectedMessageCardVariant || MESSAGE_CARD_VARIANTS[0].id };
      }
      return { ...prev, selectedCard: cardId };
    });
  }, []);

  const handleStickSelect = useCallback(() => {
    setState(prev => ({ ...prev, selectedStick: !prev.selectedStick }));
  }, []);

  const handleDiamondFlowerSelect = useCallback(() => {
    setState(prev => ({ ...prev, selectedDiamondFlower: !prev.selectedDiamondFlower }));
  }, []);

  const handleDiamondLetterSelect = useCallback(() => {
    setState(prev => ({ ...prev, selectedDiamondLetter: !prev.selectedDiamondLetter }));
  }, []);

  const handleMessageCardVariantSelect = useCallback((variantId: string) => {
    setOpenDecorationDropdown(null);
    setState(prev => ({ ...prev, selectedMessageCardVariant: variantId, selectedCard: 'message_card' }));
  }, []);

  const toggleMessageCardDropdown = useCallback(() => {
    setOpenDecorationDropdown(prev => prev === 'message_card' ? null : 'message_card');
    setState(prev => {
      if (!prev.selectedCard) {
        return { ...prev, selectedCard: 'message_card', selectedMessageCardVariant: MESSAGE_CARD_VARIANTS[0].id };
      }
      return prev;
    });
  }, []);

  const getMessageCardVariantLabel = useCallback((variantId: string | null) => {
    if (!variantId) return 'เลือกแบบการ์ดข้อความ';
    const variant = MESSAGE_CARD_VARIANTS.find(v => v.id === variantId);
    return variant ? variant.label : 'เลือกแบบการ์ดข้อความ';
  }, []);

  const finishOrder = useCallback(() => {
    if (isStoreClosedNow) {
      showToast(storeClosedToast || STORE_CLOSED_TOAST);
      return;
    }
    if (!presetProduct) {
      showToast('ไม่พบข้อมูลสินค้า');
      return;
    }
    if (
      !state.customerName.trim() ||
      !state.customerLineId.trim() ||
      (state.deliveryMethod === 'delivery' && !state.customerAddress.trim()) ||
      !state.deliveryDate ||
      !state.deliveryTime
    ) {
      showToast('กรุณากรอกข้อมูลจัดส่งให้ครบถ้วน');
      return;
    }
    const todayStr = getTodayStr();
    const tomorrowStr = getTomorrowStr();
    
    if (state.deliveryDate === tomorrowStr && state.deliveryTime < '09:00') {
      showToast('หากจัดส่งวันพรุ่งนี้ กรุณาเลือกเวลารับตั้งแต่ 09:00 น. เป็นต้นไป');
      return;
    }
    
    // For same-day delivery, check minimum time for every product type.
    if (state.deliveryDate === todayStr) {
      const minTimeForToday = getMinDeliveryTime(todayStr, minDateTime, tomorrowStr);
      
      if (state.deliveryTime < minTimeForToday) {
        showToast(`หากจัดส่งวันนี้ กรุณาเลือกเวลารับตั้งแต่ ${minTimeForToday} น. เป็นต้นไป`);
        return;
      }
    }

    if (isPresetReadyToShip && Number(presetProduct.stockQuantity || 0) <= 0) {
      showToast('สินค้าหมดชั่วคราว');
      return;
    }

    const editingId = typeof window !== 'undefined' ? window.localStorage.getItem('editing_cart_id') : null;
    const customItem = {
      id: editingId || 'af_' + Date.now(),
      type: 'artificial_flowers',
      name: presetProduct.name,
      price: totalPrice,
      qty: 1,
      details: presetProduct.description || 'ดอกไม้ประดิษฐ์',
      coverImage: presetProduct.coverImage,
      presetId: presetProduct.id,
      readyToShip: isPresetReadyToShip,
      stockQuantity: Number(presetProduct.stockQuantity || 0),
      config: {
        customerName: state.customerName,
        customerLineId: state.customerLineId,
        deliveryMethod: state.deliveryMethod,
        shippingFee: state.deliveryMethod === 'delivery' ? DELIVERY_FEE : 0,
        customerAddress: state.deliveryMethod === 'pickup' ? 'รับเองที่ นก8A' : state.customerAddress,
        deliveryDate: state.deliveryDate,
        deliveryTime: state.deliveryTime,
        additionalNote: state.additionalNote,
        presetId: presetProduct.id,
        selectedCard: state.selectedCard,
        selectedMessageCardVariant: state.selectedMessageCardVariant,
        selectedStick: state.selectedStick,
        selectedDiamondFlower: state.selectedDiamondFlower,
        selectedDiamondLetter: state.selectedDiamondLetter,
      },
    };

    try {
      const cart = JSON.parse(localStorage.getItem(CART_KEY) || '[]');
      if (editingId) {
        // Update existing item
        const index = cart.findIndex((item: any) => item.id === editingId);
        if (index !== -1) {
          cart[index] = customItem;
        }
      } else {
        // Add new item
        cart.push(customItem);
      }
      localStorage.setItem(CART_KEY, JSON.stringify(cart));
    } catch (e) {
      if (editingId) {
        localStorage.setItem(CART_KEY, JSON.stringify([customItem]));
      } else {
        localStorage.setItem(CART_KEY, JSON.stringify([customItem]));
      }
    }

    localStorage.removeItem(STORAGE_KEY);
    if (editingId) {
      localStorage.removeItem('editing_cart_id');
    }
    syncUserCartItems();
    sessionStorage.setItem('order_success_toast', '1');
    router.push('/cart');
  }, [presetProduct, state, basePrice, isPresetReadyToShip, showToast, router, isStoreClosedNow]);

  const handleBack = useCallback(() => {
    if (window.history.length > 1) {
      router.back();
    } else {
      router.push('/');
    }
  }, [router]);

  const tomorrowStr = useMemo(() => getTomorrowStr(), []);
  const todayStr = useMemo(() => getTodayStr(), []);
  const actualMinDate = useMemo(() => {
    return todayStr;
  }, [todayStr]);
  const minDateTime = useMemo(() => {
    if (presetProduct?.badge) {
      return getMinDateTimeFromBadge(presetProduct.badge);
    }
    return undefined;
  }, [presetProduct?.badge]);

  const deliveryHelperText = useMemo(() => {
    if (!presetProduct?.badge) return '';
    return buildDeliveryHelperText(presetProduct.badge, minDateTime);
  }, [presetProduct?.badge, minDateTime]);
  const initialMinTime = useMemo(
    () => getMinDeliveryTime(state.deliveryDate, minDateTime, tomorrowStr),
    [state.deliveryDate, minDateTime, tomorrowStr]
  );

  const deliveryInputStyle = {
    width: '100%',
    background: 'var(--glass-bg)',
    border: '1px solid var(--glass-border)',
    padding: '12px',
    borderRadius: '12px',
    color: 'var(--text-color)',
    fontSize: '16px',
  } as const;

  return (
    <>
      {/* Navbar */}
      <nav className="navbar">
        <div className="navbar-inner">
          <button className="back-btn-circle" onClick={handleBack}>
            <svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5">
              <path d="M15 18l-6-6 6-6" />
            </svg>
          </button>
          <Link href="/" className="nav-logo" style={{ position: 'absolute', left: '50%', transform: 'translateX(-50%)' }}>
            &quot;Bear has flower&quot;
          </Link>
        </div>
      </nav>

      <div className="page-wrap">
        {/* Heading */}
        <div className="page-heading">
          <h1>&quot;Artificial Flower&quot;</h1>
          <p className="subtitle">ออกแบบดอกไม้ประดิษฐ์ของคุณ</p>
          <StoreClosedNotice />
        </div>

        <div className="product-overview-card">
          {presetProduct?.coverImage && (
            <button
              type="button"
              className="product-hero-image"
              aria-label={`ดูรูปภาพสินค้า ${presetProduct.name || ''} แบบเต็มจอ`}
              onClick={() => setIsProductImageOpen(true)}
            >
              <img
                src={presetProduct.coverImage}
                alt={presetProduct.name || 'รูปภาพสินค้า'}
                loading="eager"
                decoding="async"
              />
            </button>
          )}

        {/* Order Summary */}
        <div className="order-summary" id="order-summary" style={{ marginTop: '20px' }}>
          <span className="summary-label">สินค้าที่เลือก</span>
          <div className="summary-chips" id="summary-chips">
            {!presetProduct ? (
              <span className="summary-empty">
                {isLoading ? 'กำลังโหลดข้อมูลสินค้า...' : 'กำลังโหลด...'}
              </span>
            ) : (
              <span className="summary-chip" style={{ display: 'flex', alignItems: 'center', gap: '8px', flexWrap: 'wrap' }}>
                {presetProduct.coverImage ? (
                  <img
                    src={presetProduct.coverImage}
                    alt={presetProduct.name || 'Product'}
                    style={{ width: '30px', height: '30px', objectFit: 'cover', borderRadius: '50%' }}
                  />
                ) : (
                  '🌸'
                )}
                <span style={{ flex: 1, minWidth: '150px' }}>
                  <strong>{presetProduct.name}</strong>
                  {presetProduct.description && (
                    <div style={{ fontSize: '0.8rem', color: '#666', marginTop: '2px', lineHeight: '1.4' }}>
                      {presetProduct.description}
                    </div>
                  )}
                </span>
              </span>
            )}
          </div>
        </div>

        <div className="product-action-row">
          <a className="product-inquiry-button" href="https://line.me/R/ti/p/@145dmmit" target="_blank" rel="noopener noreferrer">
            สอบถามเพิ่มเติมเกี่ยวกับสินค้า
          </a>
          <button type="button" className="product-share-button" onClick={shareProduct} aria-label="แชร์สินค้า" title="แชร์สินค้า">
            <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
              <circle cx="18" cy="5" r="3" />
              <circle cx="6" cy="12" r="3" />
              <circle cx="18" cy="19" r="3" />
              <line x1="8.6" y1="13.5" x2="15.4" y2="17.5" />
              <line x1="15.4" y1="6.5" x2="8.6" y2="10.5" />
            </svg>
          </button>
        </div>
        </div>

        {/* Selection Bar (Desktop/iPad) */}
        <div className="selection-bar">
          <div className="bar-step-info">
            ราคา:{' '}
            <strong id="desktop-price-val" style={{ color: 'var(--rose-gold)', fontSize: '1.4rem' }}>
              {totalPrice.toLocaleString()}
            </strong>{' '}
            บาท
          </div>
          <div className="btn-group">
            <button
              className="btn-next"
              onClick={finishOrder}
              disabled={isStoreClosedNow}
              style={{ padding: '10px 30px', opacity: isStoreClosedNow ? 0.5 : 1, cursor: isStoreClosedNow ? 'not-allowed' : 'pointer' }}
            >
              เพิ่มลงตะกร้า
            </button>
          </div>
        </div>

        {/* Main Box - Delivery Form */}
        <div className="main-box" id="main-box" style={{ marginTop: '30px', justifyContent: 'flex-start' }}>
          <div className="qty-header">
            <h3>ข้อมูลการจัดส่ง</h3>
            <p>กรอกข้อมูลสำหรับการจัดส่งดอกไม้</p>
          </div>

          <div style={{ width: '100%', marginTop: '20px' }}>
            <div className="form-group">
              <label>ชื่อผู้รับ <span style={{ color: '#e53935' }}>*</span></label>
              <input
                type="text"
                id="ipt-name"
                placeholder="ชื่อ"
                value={state.customerName}
                onChange={e => updateField('customerName', e.target.value)}
                style={{ fontSize: '16px' }}
              />
            </div>

            <div className="form-group">
              <label>ไอดีไลน์ <span style={{ color: '#e53935' }}>*</span></label>
              <input
                type="tel"
                id="ipt-line-id"
                placeholder="กรอกไอดีไลน์สำหรับติดต่อ"
                value={state.customerLineId}
                onChange={e => updateField('customerLineId', e.target.value)}
                style={{ fontSize: '16px' }}
              />
            </div>

            <div className="form-group">
              <label>วิธีการรับสินค้า <span style={{ color: '#e53935' }}>*</span></label>
              <div className="delivery-method-grid">
                <button
                  type="button"
                  className={`delivery-method-card ${state.deliveryMethod === 'delivery' ? 'active' : ''}`}
                  onClick={() => updateField('deliveryMethod', 'delivery')}
                >
                  <span className="delivery-method-title">จัดส่ง</span>
                  <span className="delivery-method-sub">ค่าส่ง +{DELIVERY_FEE} บาท</span>
                </button>
                <button
                  type="button"
                  className={`delivery-method-card ${state.deliveryMethod === 'pickup' ? 'active' : ''}`}
                  onClick={() => updateField('deliveryMethod', 'pickup')}
                >
                  <span className="delivery-method-title">รับเอง</span>
                  <span className="delivery-method-sub">รับได้ที่ นก8A (ฟรี)</span>
                </button>
              </div>
            </div>

            {state.deliveryMethod === 'delivery' ? (
              <div className="form-group">
                <label>ที่อยู่จัดส่ง <span style={{ color: '#e53935' }}>*</span></label>
                <textarea
                  id="ipt-address"
                  placeholder="ชื่อหอ.."
                  value={state.customerAddress}
                  onChange={e => updateField('customerAddress', e.target.value)}
                  style={{ fontSize: '16px' }}
                />
                <div className="form-note"><span style={{ color: '#e53935' }}>จัดส่งเฉพาะบริเวณรอบม.เกษตรกำแพงแสน</span></div>
              </div>
            ) : (
              <div className="pickup-info-box">
                <div className="pickup-info-title">สถานที่รับสินค้า</div>
                <div className="pickup-info-text">รับได้ที่ <strong>นก8A</strong> (ไม่มีค่าจัดส่ง)</div>
              </div>
            )}

            <div className="delivery-datetime-row">
              <div className="form-group">
                <label>วันที่จัดส่ง <span style={{ color: '#e53935' }}>*</span></label>
                <DatePicker
                  id="ipt-date"
                  placeholder="เลือกวันที่"
                  value={state.deliveryDate || undefined}
                  minDate={actualMinDate}
                  minDateTime={minDateTime}
                  onChange={handleDeliveryDateChange}
                  style={deliveryInputStyle}
                />
              </div>

              <div className="form-group">
                <label>เวลาจัดส่ง <span style={{ color: '#e53935' }}>*</span></label>
                <TimePicker
                  id="ipt-time"
                  placeholder="เลือกเวลา"
                  value={state.deliveryTime || undefined}
                  selectedDate={state.deliveryDate}
                  minTime={initialMinTime}
                  minDateTime={minDateTime}
                  onChange={handleDeliveryTimeChange}
                  style={deliveryInputStyle}
                />
              </div>
            </div>

            <div className="delivery-datetime-notes">
              <span
                id="delivery-warning"
                style={{ fontSize: '.75rem', color: 'red', marginTop: '6px', display: 'block', lineHeight: '1.4' }}
              >
                {!isPresetReadyToShip && (
                  <>
                    <svg
                      width="15"
                      height="15"
                      viewBox="0 0 24 24"
                      fill="none"
                      stroke="currentColor"
                      strokeWidth="2.5"
                      strokeLinecap="round"
                      strokeLinejoin="round"
                      style={{ verticalAlign: 'middle', marginRight: '4px' }}
                    >
                      <circle cx="12" cy="12" r="10" />
                      <path d="M12 8v4l3 3" />
                    </svg>
                    {presetProduct?.badge
                      ? getDeliveryAdvanceWarningText(presetProduct.badge)
                      : 'สั่งล่วงหน้าอย่างน้อย 1 วัน'}
                  </>
                )}
              </span>
              {deliveryHelperText && (
                <span
                  style={{ fontSize: '.75rem', color: 'var(--mid-brown)', marginTop: '6px', display: 'block', lineHeight: '1.4' }}
                >
                  {deliveryHelperText}
                </span>
              )}
            </div>

            <div className="form-group">
              <label>เลือกการ์ด (ถ้ามี)</label>
              <div className="color-grid" style={{ marginTop: '10px' }}>
                <div
                  className={`color-card decor-card ${state.selectedCard === 'blank_card' ? 'selected' : ''}`}
                  onClick={() => handleCardSelect('blank_card')}
                >
                  <div className="color-swatch" style={{ overflow: 'hidden', display: 'flex', alignItems: 'center', justifyContent: 'center', background: 'var(--warm-white)', border: '1px solid var(--glass-border)' }}>
                    <img src="/images/Glitter Rose/การ์ดเปล่า.png" alt="การ์ดเปล่า" style={{ width: '100%', height: '100%', objectFit: 'cover', borderRadius: 'inherit' }} />
                  </div>
                  <span className="color-name" style={{ textTransform: 'none', fontSize: '.8rem', marginBottom: '4px' }}>การ์ดเปล่า</span>
                  <span style={{ fontSize: '.7rem', fontWeight: 700, color: '#4caf50', background: '#e8f5e9', padding: '2px 10px', borderRadius: '12px', letterSpacing: '.02em' }}>ฟรี</span>
                </div>

                <div
                  className={`color-card decor-card ${state.selectedCard === 'message_card' ? 'selected' : ''} ${openDecorationDropdown === 'message_card' ? 'dropdown-active' : ''}`}
                  onClick={() => handleCardSelect('message_card')}
                >
                  <div className="color-swatch" style={{ overflow: 'hidden', display: 'flex', alignItems: 'center', justifyContent: 'center', background: 'var(--warm-white)', border: '1px solid var(--glass-border)' }}>
                    <img src="/images/Glitter Rose/การ์ดข้อความ.png" alt="การ์ดข้อความ" style={{ width: '100%', height: '100%', objectFit: 'cover', borderRadius: 'inherit' }} />
                  </div>
                  <div className={`ribbon-variant-dropdown ${openDecorationDropdown === 'message_card' ? 'open' : ''}`} onClick={(e) => e.stopPropagation()}>
                    <button
                      type="button"
                      className="color-name ribbon-variant-trigger"
                      onClick={toggleMessageCardDropdown}
                      aria-expanded={openDecorationDropdown === 'message_card'}
                    >
                      <span>{state.selectedCard === 'message_card' ? getMessageCardVariantLabel(state.selectedMessageCardVariant) : 'การ์ดข้อความ'}</span>
                      <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round">
                        <path d="m6 9 6 6 6-6" />
                      </svg>
                    </button>
                    <div className="ribbon-variant-menu">
                      {MESSAGE_CARD_VARIANTS.map(option => (
                        <button
                          key={option.id}
                          type="button"
                          className={`color-name ribbon-variant-option ${state.selectedMessageCardVariant === option.id ? 'selected' : ''}`}
                          onClick={() => handleMessageCardVariantSelect(option.id)}
                        >
                          {option.label}
                        </button>
                      ))}
                    </div>
                  </div>
                  <span style={{ fontSize: '.7rem', fontWeight: 700, color: 'var(--rose-gold)', background: 'rgba(201,149,107,0.1)', padding: '2px 10px', borderRadius: '12px', letterSpacing: '.02em' }}>+5 ฿</span>
                </div>

                <div
                  className={`color-card decor-card ${state.selectedStick ? 'selected' : ''}`}
                  onClick={handleStickSelect}
                >
                  <div className="color-swatch" style={{ overflow: 'hidden', display: 'flex', alignItems: 'center', justifyContent: 'center', background: 'var(--warm-white)', border: '1px solid var(--glass-border)' }}>
                    <img src="/images/Glitter Rose/ก้านเสียบ.png" alt="ก้านเสียบ" style={{ width: '100%', height: '100%', objectFit: 'cover', borderRadius: 'inherit' }} />
                  </div>
                  <span className="color-name" style={{ textTransform: 'none', fontSize: '.8rem', marginBottom: '4px' }}>ก้านเสียบ</span>
                  <span style={{ fontSize: '.7rem', fontWeight: 700, color: 'var(--rose-gold)', background: 'rgba(201,149,107,0.1)', padding: '2px 10px', borderRadius: '12px', letterSpacing: '.02em' }}>+5 ฿</span>
                </div>

                <div
                  className={`color-card decor-card ${state.selectedDiamondFlower ? 'selected' : ''}`}
                  onClick={handleDiamondFlowerSelect}
                >
                  <div className="color-swatch" style={{ overflow: 'hidden', display: 'flex', alignItems: 'center', justifyContent: 'center', background: 'var(--warm-white)', border: '1px solid var(--glass-border)' }}>
                    <img src="/images/ติดเพชรดอกไม้.png" alt="ติดเพชรดอกไม้" style={{ width: '100%', height: '100%', objectFit: 'cover', borderRadius: 'inherit' }} />
                  </div>
                  <span className="color-name" style={{ textTransform: 'none', fontSize: '.8rem', marginBottom: '4px' }}>ติดเพชรดอกไม้</span>
                  <span style={{ fontSize: '.7rem', fontWeight: 700, color: '#4caf50', background: '#e8f5e9', padding: '2px 10px', borderRadius: '12px', letterSpacing: '.02em' }}>ฟรี</span>
                </div>

                <div
                  className={`color-card decor-card ${state.selectedDiamondLetter ? 'selected' : ''}`}
                  onClick={handleDiamondLetterSelect}
                >
                  <div className="color-swatch" style={{ overflow: 'hidden', display: 'flex', alignItems: 'center', justifyContent: 'center', background: 'var(--warm-white)', border: '1px solid var(--glass-border)' }}>
                    <img src="/images/ติดเพชรตัวอักษร.png" alt="ติดเพชรตัวอักษร" style={{ width: '100%', height: '100%', objectFit: 'cover', borderRadius: 'inherit' }} />
                  </div>
                  <span className="color-name" style={{ textTransform: 'none', fontSize: '.8rem', marginBottom: '4px' }}>ติดเพชรตัวอักษร</span>
                  <span style={{ fontSize: '.7rem', fontWeight: 700, color: '#4caf50', background: '#e8f5e9', padding: '2px 10px', borderRadius: '12px', letterSpacing: '.02em' }}>ฟรี</span>
                </div>
              </div>
            </div>

            <div className="form-group">
              <label>รายละเอียดเพิ่มเติม (ถ้ามี)</label>
              <textarea
                id="ipt-note"
                placeholder="เช่น ฝากเขียนการ์ด เขียนว่า..."
                value={state.additionalNote}
                onChange={e => updateField('additionalNote', e.target.value)}
                style={{ fontSize: '16px' }}
              />
            </div>
          </div>
        </div>
      </div>

      {/* Sticky Bottom Bar (Mobile) */}
      <div className="sticky-bottom" id="sticky-bottom">
        <div className="sticky-price">
          <span id="sticky-price-val">{totalPrice.toLocaleString()}</span>
          <small>บาท</small>
        </div>
        <div className="sticky-btn-row">
          <button
            className="sticky-next"
            onClick={finishOrder}
            disabled={isStoreClosedNow}
            style={{ opacity: isStoreClosedNow ? 0.5 : 1, cursor: isStoreClosedNow ? 'not-allowed' : 'pointer' }}
          >
            เพิ่มลงตะกร้า
          </button>
        </div>
      </div>

      {isProductImageOpen && presetProduct?.coverImage && (
        <div className="product-image-lightbox" role="dialog" aria-modal="true" aria-label="รูปภาพสินค้าแบบเต็มจอ" onClick={() => setIsProductImageOpen(false)}>
          <button type="button" className="product-image-lightbox-close" aria-label="ปิดรูปภาพ" onClick={() => setIsProductImageOpen(false)}>×</button>
          <img src={presetProduct.coverImage} alt={presetProduct.name || 'รูปภาพสินค้าแบบเต็มจอ'} onClick={(event) => event.stopPropagation()} />
        </div>
      )}
    </>
  );
}

// Wrapper with Toast provider
export default function ArtificialFlowers() {
  return (
    <ToastProvider>
      <ArtificialFlowersContent />
    </ToastProvider>
  );
}

// Utility functions
function getTodayStr(): string {
  const d = new Date();
  const year = d.getFullYear();
  const month = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

function getTomorrowStr(): string {
  const d = new Date();
  d.setDate(d.getDate() + 1);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}

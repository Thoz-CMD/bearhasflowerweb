'use client';
import { useState, useEffect, useCallback, useMemo, useRef } from 'react';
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

// ===== Constants =====
const ROSE_PRICES = [
  { qty: 1, price: 79 },
  { qty: 3, price: 159 },
  { qty: 5, price: 189 },
  { qty: 7, price: 259 },
  { qty: 10, price: 299 },
  { qty: 12, price: 329 },
  { qty: 14, price: 359 },
  { qty: 20, price: 529 },
  { qty: 30, price: 739 },
  { qty: 40, price: 899 },
  { qty: 50, price: 1000 },
];

const ROSE_COLORS = [
  { id: 'red', name: 'แดง', img: '/images/Glitter Rose/ริบบิ้นแดง.jpg' },
  { id: 'pink', name: 'ชมพู', img: '/images/Glitter Rose/ริบบิ้นชมพู.jpg' },
  { id: 'blue', name: 'น้ำเงิน', img: '/images/Glitter Rose/ริบบิ้นน้ำเงิน.jpg' },
  { id: 'white', name: 'ขาว', img: '/images/Glitter Rose/ริบบิ้นขาว.jpg' },
  { id: 'sky', name: 'ฟ้า', img: '/images/Glitter Rose/ริบบิ้นฟ้า.jpg' },
  { id: 'purple', name: 'ม่วง', img: '/images/Glitter Rose/ริบบิ้นม่วง.jpg' },
];

const ROSE_LAYERS = [
  { id: 'ramy_white', name: 'รามี่ขาว', img: '/images/Glitter Rose/รามี่ขาว.png' },
  { id: 'pearl_net_white', name: 'ตาข่ายมุกขาว', img: '/images/Glitter Rose/ตาข่ายขอบมุกขาว.jpg' },
  { id: 'sa_paper_white', name: 'กระดาษสาขาว', img: '/images/Glitter Rose/กระดาษสาขาว.png' },
  { id: 'ramy_black', name: 'รามี่ดำ', img: '/images/Glitter Rose/รามี่ดำ.png' },
  { id: 'pearl_net_black', name: 'ตาข่ายมุกดำ', img: '/images/Glitter Rose/ตาข่ายขอบมุกดำ.jpg' },
  { id: 'sa_paper_black', name: 'กระดาษสาดำ', img: '/images/Glitter Rose/กระดาษสาดำ.png' },
];

const ROSE_PAPERS = [
  { id: 'white_solid', name: 'ขาวทึบ', img: '/images/Glitter Rose/ขาวทึบ.jpg' },
  { id: 'white_clear', name: 'ขาวใส', img: '/images/Glitter Rose/ขาวใส.jpg' },
  { id: 'white_gold', name: 'ขาวขอบทอง', img: '/images/Glitter Rose/ขาวขอบทอง.jpg' },
  { id: 'black_solid', name: 'ดำทึบ', img: '/images/Glitter Rose/ดำทึบ.jpg' },
  { id: 'black_gold', name: 'ดำขอบทอง', img: '/images/Glitter Rose/ดำขอบทอง.jpg' },
];

interface ShapeOption {
  id: string;
  name: string;
  price: number;
  img?: string;
}

const ROSE_SHAPES: ShapeOption[] = [
  { id: 'triangle', name: 'สามเหลี่ยม', price: 0 },
  { id: 'rectangle', name: 'สี่เหลี่ยม', price: 0 },
  { id: 'open_front', name: 'เปิดหน้า', price: 0 },
  { id: 'bouquet_triangle', name: 'ช่อฟูสามเหลี่ยม', price: 25 },
  { id: 'bouquet_rectangle', name: 'ช่อฟูสี่เหลี่ยม', price: 25 },
];

const ROSE_DECORATIONS = [
  { id: 'ribbon_jfy_clear', name: 'โบว์คาดช่อ JUST FOR YOU โปร่ง', price: 15, img: '/images/Glitter Rose/โบว์คาดช่อ JUST FOR YOU โปร่ง.webp' },
  { id: 'ribbon_jfy_solid', name: 'โบว์คาดช่อ JUST FOR YOU ทึบ', price: 15, img: '/images/Glitter Rose/โบว์คาดช่อ JUST FOR YOU ทึบ.png' },
  { id: 'butterfly', name: 'ผีเสื้อ', price: 0, img: '/images/Glitter Rose/ผีเสื้อ.jpg' },
  { id: 'blank_card', name: 'การ์ดเปล่า', price: 0, img: '/images/Glitter Rose/การ์ดเปล่า.png' },
  { id: 'message_card', name: 'การ์ดข้อความ', price: 5, img: '/images/Glitter Rose/การ์ดข้อความ.png' },
  { id: 'stick', name: 'ก้านเสียบ', price: 5, img: '/images/Glitter Rose/ก้านเสียบ.png' },
  { id: 'white_pearl', name: 'มุกขาว', price: 5, img: '/images/Glitter Rose/มุกขาว.jpg' },
  { id: 'fairy_light', name: 'ไฟ', price: 15, img: '/images/Glitter Rose/ไฟ.jpg' },
  { id: 'crown', name: 'มงกุฎ', price: 15, img: '/images/Glitter Rose/มงกุฏ.jpg' },
];

const RIBBON_JFY_CLEAR_VARIANTS = [
  { id: 'white_clear', label: 'โบว์คาดช่อ JUST FOR YOU สีขาวโปร่ง' },
  { id: 'black_clear', label: 'โบว์คาดช่อ JUST FOR YOU สีดำโปร่ง' },
  { id: 'red_clear', label: 'โบว์คาดช่อ JUST FOR YOU สีแดงโปร่ง' },
  { id: 'pink_clear', label: 'โบว์คาดช่อ JUST FOR YOU สีชมพูโปร่ง' },
];

const RIBBON_JFY_SOLID_VARIANTS = [
  { id: 'white_solid', label: 'โบว์คาดช่อ JUST FOR YOU สีขาวทึบ' },
  { id: 'black_solid', label: 'โบว์คาดช่อ JUST FOR YOU สีดำทึบ' },
  { id: 'red_solid', label: 'โบว์คาดช่อ JUST FOR YOU สีแดงทึบ' },
];

const MESSAGE_CARD_VARIANTS = [
  { id: 'valentine_1', label: "Happy Valentine's day 1" },
  { id: 'valentine_2', label: "Happy Valentine's day 2" },
  { id: 'valentine_3', label: "Happy Valentine's day 3" },
  { id: 'anniversary_1', label: 'Happy Anniversary 1' },
  { id: 'anniversary_2', label: 'Happy Anniversary 2' },
  { id: 'birthday', label: 'Happy Birthday' },
  { id: 'congratulation', label: 'CONGRATULATION' },
];

const STEPS = [
  { name: 'Rose', icon: '🌹', text: 'เลือกจำนวนดอกกุหลาบ' },
  { name: 'Secondary Layer', icon: '🌿', text: 'เลือกดอกไม้ประกอบ' },
  { name: 'Paper', icon: '📜', text: 'เลือกกระดาษห่อ' },
  { name: 'Decorations', icon: '✨', text: 'เลือกการตกแต่ง' },
  { name: 'Address', icon: '📍', text: 'ที่อยู่สำหรับจัดส่ง' },
];

const STORAGE_KEY = 'bear_flower_v1';
const CART_KEY = 'bear_flower_cart';

// ===== Helpers =====
function getTomorrowStr() {
  const d = new Date();
  d.setDate(d.getDate() + 1);
  return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0');
}

function getTodayStr() {
  const d = new Date();
  return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0');
}

function getMinDeliveryStr(qty: number | null) {
  const d = new Date();
  let offset = 1;
  if (qty && qty >= 40) offset = 3;
  else if (qty && qty >= 30) offset = 2;
  d.setDate(d.getDate() + offset);
  return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0');
}

function getLayerExtraPrice(qty: number | null) {
  const q = qty || 0;
  if (q <= 3) return 0;
  if (q <= 10) return 10;
  if (q <= 20) return 15;
  return 20; // 30-50
}

interface GlitterState {
  current: number;
  maxStepReached: number;
  selectedQty: number | null;
  selectedColors: string[];
  selectedLayers: string[];
  selectedPaper: string | null;
  selectedShape: string | null;
  selectedDecorations: string[];
  selectedRibbonJfyClearVariant: string | null;
  selectedRibbonJfySolidVariant: string | null;
  selectedMessageCardVariant: string | null;
  basePrice: number;
  customerName: string;
  customerLineId: string;
  deliveryMethod: 'delivery' | 'pickup';
  customerAddress: string;
  deliveryDate: string;
  deliveryTime: string;
  additionalNote: string;
}

const initialState: GlitterState = {
  current: 0,
  maxStepReached: 0,
  selectedQty: null,
  selectedColors: [],
  selectedLayers: [],
  selectedPaper: null,
  selectedShape: null,
  selectedDecorations: [],
  selectedRibbonJfyClearVariant: null,
  selectedRibbonJfySolidVariant: null,
  selectedMessageCardVariant: null,
  basePrice: 0,
  customerName: '',
  customerLineId: '',
  deliveryMethod: 'delivery',
  customerAddress: '',
  deliveryDate: '',
  deliveryTime: '',
  additionalNote: '',
};

function GlitterRoseContent() {
  const router = useRouter();
  const { showToast } = useToast();
  const { presetProduct, isLoading, error } = usePresetProduct();
  const { isClosed: isStoreClosedNow, toast: storeClosedToast } = useStoreHours();
  const presetLoadedRef = useRef(false);
  const [isHydrated, setIsHydrated] = useState(false);

  const [state, setState] = useState<GlitterState>(initialState);
  const [isHydrated, setIsHydrated] = useState(false);

  // Load saved state after hydration to prevent mismatch
  useEffect(() => {
    if (typeof window === 'undefined') return;
    setIsHydrated(true);

    const urlParams = new URLSearchParams(window.location.search);
    const isEditMode = urlParams.get('edit') === 'true';

    // Restore from shared link (config param)
    const configParam = urlParams.get('config');
    if (configParam) {
      try {
        const decoded = JSON.parse(decodeURIComponent(atob(configParam)));
        setState((prev) => ({
          ...initialState,
          ...decoded,
          current: 0,
          maxStepReached: decoded.maxStepReached ?? 0,
        }));
        return;
      } catch (err) {
        console.error('Failed to restore shared config', err);
      }
    }

    if (!isEditMode) {
      window.localStorage.removeItem('editing_cart_id');
      window.localStorage.removeItem(STORAGE_KEY);
      setIsHydrated(true);
      return;
    }
    try {
      let source: any = null;
      const editingId = window.localStorage.getItem('editing_cart_id');
      if (editingId) {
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
          ...initialState,
          ...source,
          customerLineId: source.customerLineId || source.customerPhone || '',
          deliveryMethod: source.deliveryMethod === 'pickup' ? 'pickup' : 'delivery',
          customerAddress: source.customerAddress === 'รับเองที่ นก8A' ? '' : (source.customerAddress || ''),
        });
      }
    } catch (err) {
      console.error('Failed to parse saved state', err);
    } finally {
      setIsHydrated(true);
    }
  }, []);

  const [dropdownOpen, setDropdownOpen] = useState(false);
  const [openDecorationDropdown, setOpenDecorationDropdown] = useState<string | null>(null);
  const [showReceipt, setShowReceipt] = useState(false);
  const [isProductImageOpen, setIsProductImageOpen] = useState(false);

  const shareProduct = useCallback(async () => {
    // Encode current selections into URL
    const configPayload = {
      selectedQty: state.selectedQty,
      selectedColors: state.selectedColors,
      selectedLayers: state.selectedLayers,
      selectedPaper: state.selectedPaper,
      selectedShape: state.selectedShape,
      selectedDecorations: state.selectedDecorations,
      selectedRibbonJfyClearVariant: state.selectedRibbonJfyClearVariant,
      selectedRibbonJfySolidVariant: state.selectedRibbonJfySolidVariant,
      selectedMessageCardVariant: state.selectedMessageCardVariant,
      maxStepReached: state.maxStepReached,
    };
    const configEncoded = btoa(encodeURIComponent(JSON.stringify(configPayload)));
    const baseUrl = window.location.origin + window.location.pathname;
    const existingParams = new URLSearchParams(window.location.search);
    existingParams.set('config', configEncoded);
    // Keep preset param if present
    const shareUrl = baseUrl + '?' + existingParams.toString();

    const shareData = {
      title: presetProduct?.name || 'Bear has flower',
      text: presetProduct?.description || 'ดูสินค้าจาก Bear has flower',
      url: shareUrl,
    };
    if (navigator.share) {
      await navigator.share(shareData).catch(() => undefined);
      return;
    }
    await navigator.clipboard?.writeText(shareUrl);
    showToast('คัดลอกลิงก์พร้อมตัวเลือกแล้ว');
  }, [presetProduct, showToast, state]);

  // Sync state to localStorage (and auto-update cart if editing)
  useEffect(() => {
    if (typeof window === 'undefined' || !isHydrated) return;
    try {
      window.localStorage.setItem(STORAGE_KEY, JSON.stringify(state));

      // Auto-update cart if editing
      const editingId = window.localStorage.getItem('editing_cart_id');
      if (editingId) {
        const cartStr = window.localStorage.getItem(CART_KEY) || '[]';
        const cart = JSON.parse(cartStr);
        const itemIndex = cart.findIndex((i: any) => i.id === editingId);
        if (itemIndex !== -1) {
          const total = calculateTotalPrice();
          const colorNames = state.selectedColors.map(c => ROSE_COLORS.find(rc => rc.id === c)?.name).join(', ');
          
          cart[itemIndex] = {
            ...cart[itemIndex],
            name: 'ช่อกุหลาบกริตเตอร์ (' + (state.selectedQty || 0) + ' ดอก)',
            price: total,
            details: 'สี: ' + colorNames,
            config: { ...state, productCoverImage: presetProduct?.coverImage || '' }
          };
          window.localStorage.setItem(CART_KEY, JSON.stringify(cart));
        }
      }
    } catch (e) {
      console.error('Failed to save state', e);
    }
  }, [state, presetProduct]);

  // Load preset product configurations if necessary
  useEffect(() => {
    if (presetProduct && !isLoading && !window.location.search.includes('edit=true') && !presetLoadedRef.current) {
      const config = presetProduct.config;
      if (config) {
        presetLoadedRef.current = true;
        let extra = 0;
        const layerUnitPrice = getLayerExtraPrice(config.selectedQty);
        const layersCount = config.selectedLayers ? config.selectedLayers.length : 0;
        if (layersCount > 1 && layerUnitPrice > 0) {
          extra += (layersCount - 1) * layerUnitPrice;
        }
        if (config.selectedDecorations) {
          extra += config.selectedDecorations.reduce((acc: number, id: string) => {
            const item = ROSE_DECORATIONS.find(x => x.id === id);
            return acc + (item ? item.price : 0);
          }, 0);
        }

        const calculatedBasePrice = Math.max(0, (presetProduct.price || 0) - extra);
        
        setState(prev => ({
          ...prev,
          selectedQty: config.selectedQty || null,
          selectedColors: config.selectedColors || [],
          selectedLayers: config.selectedLayers || [],
          selectedPaper: config.selectedPaper || null,
          selectedShape: config.selectedShape || null,
          selectedDecorations: config.selectedDecorations || [],
          selectedRibbonJfyClearVariant: config.selectedRibbonJfyClearVariant || (config.selectedDecorations?.includes('ribbon_jfy_clear') ? RIBBON_JFY_CLEAR_VARIANTS[0].id : null),
          selectedRibbonJfySolidVariant: config.selectedRibbonJfySolidVariant || (config.selectedDecorations?.includes('ribbon_jfy_solid') ? RIBBON_JFY_SOLID_VARIANTS[0].id : null),
          selectedMessageCardVariant: config.selectedMessageCardVariant || (config.selectedDecorations?.includes('message_card') ? MESSAGE_CARD_VARIANTS[0].id : null),
          basePrice: calculatedBasePrice,
          current: 4,
          maxStepReached: 4,
        }));
      }
    }
  }, [presetProduct, isLoading]);

  useEffect(() => {
    if (isLoading) showToast('กำลังโหลดแบบสินค้าสำเร็จรูป...');
    else if (presetProduct) {
      if (presetProduct.readyToShip && Number(presetProduct.stockQuantity || 0) <= 0) {
        showToast('สินค้าหมดชั่วคราว');
        const t = setTimeout(() => router.push('/'), 900);
        return () => clearTimeout(t);
      } else {
        showToast('โหลดแบบสินค้าสำเร็จรูปเสร็จสิ้น!');
      }
    } else if (error) {
      showToast(error);
    }
  }, [presetProduct, isLoading, error, router, showToast]);

  useEffect(() => {
    if (typeof window !== 'undefined' && sessionStorage.getItem('order_success_toast')) {
      sessionStorage.removeItem('order_success_toast');
      const t = setTimeout(() => showToast('เพิ่มลงตะกร้าเรียบร้อยแล้ว!'), 300);
      return () => clearTimeout(t);
    }
  }, [showToast]);

  useEffect(() => {
    const minDelivery = getTodayStr();
    if (state.deliveryDate && state.deliveryDate < minDelivery) {
      setState(prev => ({ ...prev, deliveryDate: '', deliveryTime: '' }));
    }
  }, [state.deliveryDate]);

  // Derived state calculations
  const calculateTotalPrice = useCallback(() => {
    let total = state.basePrice;
    const layerUnitPrice = getLayerExtraPrice(state.selectedQty);
    if (state.selectedLayers.length > 1 && layerUnitPrice > 0) {
      total += (state.selectedLayers.length - 1) * layerUnitPrice;
    }
    total += state.selectedDecorations.reduce((acc, id) => {
      const item = ROSE_DECORATIONS.find(x => x.id === id);
      return acc + (item ? item.price : 0);
    }, 0);
    if (state.selectedShape) {
      const shapeItem = ROSE_SHAPES.find(x => x.id === state.selectedShape);
      if (shapeItem && shapeItem.price) {
        total += shapeItem.price;
      }
    }
    if (state.deliveryMethod === 'delivery') {
      total += 10;
    }
    return total;
  }, [state]);

  const totalPrice = calculateTotalPrice();

  const updateField = (field: keyof GlitterState, value: any) => {
    setState(prev => ({ ...prev, [field]: value }));
  };

  const selectQty = (qty: number, price: number) => {
    setState(prev => {
      let newState = { ...prev, selectedQty: qty, basePrice: price };
      // Filter out invalid shapes if qty < 10
      if (qty < 10 && (prev.selectedShape === 'bouquet_triangle' || prev.selectedShape === 'bouquet_rectangle')) {
        newState.selectedShape = null;
      }
      return newState;
    });
    setDropdownOpen(false);
  };

  const toggleArraySelection = (field: 'selectedColors' | 'selectedLayers' | 'selectedDecorations', id: string) => {
    setState(prev => {
      const arr = prev[field];
      const isSelected = arr.includes(id);
      const nextState = { ...prev, [field]: isSelected ? arr.filter(x => x !== id) : [...arr, id] };
      if (field === 'selectedDecorations' && id === 'ribbon_jfy_clear') {
        nextState.selectedRibbonJfyClearVariant = isSelected ? null : (prev.selectedRibbonJfyClearVariant || RIBBON_JFY_CLEAR_VARIANTS[0].id);
        setOpenDecorationDropdown(isSelected ? null : 'ribbon_jfy_clear');
      }
      if (field === 'selectedDecorations' && id === 'ribbon_jfy_solid') {
        nextState.selectedRibbonJfySolidVariant = isSelected ? null : (prev.selectedRibbonJfySolidVariant || RIBBON_JFY_SOLID_VARIANTS[0].id);
        setOpenDecorationDropdown(isSelected ? null : 'ribbon_jfy_solid');
      }
      if (field === 'selectedDecorations' && id === 'message_card') {
        nextState.selectedMessageCardVariant = isSelected ? null : (prev.selectedMessageCardVariant || MESSAGE_CARD_VARIANTS[0].id);
        setOpenDecorationDropdown(isSelected ? null : 'message_card');
      }
      return nextState;
    });
  };

  const selectRibbonJfyClearVariant = (variantId: string) => {
    setState(prev => ({
      ...prev,
      selectedDecorations: prev.selectedDecorations.includes('ribbon_jfy_clear')
        ? prev.selectedDecorations
        : [...prev.selectedDecorations, 'ribbon_jfy_clear'],
      selectedRibbonJfyClearVariant: variantId,
    }));
    setOpenDecorationDropdown(null);
  };

  const toggleRibbonJfyClearDropdown = () => {
    setState(prev => ({
      ...prev,
      selectedDecorations: prev.selectedDecorations.includes('ribbon_jfy_clear')
        ? prev.selectedDecorations
        : [...prev.selectedDecorations, 'ribbon_jfy_clear'],
      selectedRibbonJfyClearVariant: prev.selectedRibbonJfyClearVariant || RIBBON_JFY_CLEAR_VARIANTS[0].id,
    }));
    setOpenDecorationDropdown(prev => prev === 'ribbon_jfy_clear' ? null : 'ribbon_jfy_clear');
  };

  const getRibbonJfyClearVariantLabel = (variantId: string | null) => (
    RIBBON_JFY_CLEAR_VARIANTS.find(item => item.id === variantId)?.label || 'เลือกสีโบว์โปร่ง'
  );

  const selectRibbonJfySolidVariant = (variantId: string) => {
    setState(prev => ({
      ...prev,
      selectedDecorations: prev.selectedDecorations.includes('ribbon_jfy_solid')
        ? prev.selectedDecorations
        : [...prev.selectedDecorations, 'ribbon_jfy_solid'],
      selectedRibbonJfySolidVariant: variantId,
    }));
    setOpenDecorationDropdown(null);
  };

  const toggleRibbonJfySolidDropdown = () => {
    setState(prev => ({
      ...prev,
      selectedDecorations: prev.selectedDecorations.includes('ribbon_jfy_solid')
        ? prev.selectedDecorations
        : [...prev.selectedDecorations, 'ribbon_jfy_solid'],
      selectedRibbonJfySolidVariant: prev.selectedRibbonJfySolidVariant || RIBBON_JFY_SOLID_VARIANTS[0].id,
    }));
    setOpenDecorationDropdown(prev => prev === 'ribbon_jfy_solid' ? null : 'ribbon_jfy_solid');
  };

  const getRibbonJfySolidVariantLabel = (variantId: string | null) => (
    RIBBON_JFY_SOLID_VARIANTS.find(item => item.id === variantId)?.label || 'เลือกสีโบว์ทึบ'
  );

  const selectMessageCardVariant = (variantId: string) => {
    setState(prev => ({
      ...prev,
      selectedDecorations: prev.selectedDecorations.includes('message_card')
        ? prev.selectedDecorations
        : [...prev.selectedDecorations, 'message_card'],
      selectedMessageCardVariant: variantId,
    }));
    setOpenDecorationDropdown(null);
  };

  const toggleMessageCardDropdown = () => {
    setState(prev => ({
      ...prev,
      selectedDecorations: prev.selectedDecorations.includes('message_card')
        ? prev.selectedDecorations
        : [...prev.selectedDecorations, 'message_card'],
      selectedMessageCardVariant: prev.selectedMessageCardVariant || MESSAGE_CARD_VARIANTS[0].id,
    }));
    setOpenDecorationDropdown(prev => prev === 'message_card' ? null : 'message_card');
  };

  const getMessageCardVariantLabel = (variantId: string | null) => (
    MESSAGE_CARD_VARIANTS.find(item => item.id === variantId)?.label || 'เลือกแบบการ์ดข้อความ'
  );

  const selectPaper = (id: string) => {
    updateField('selectedPaper', id);
    setTimeout(() => {
      document.getElementById('shape-section')?.scrollIntoView({ behavior: 'smooth', block: 'start' });
    }, 250);
  };

  const selectShape = (id: string) => {
    updateField('selectedShape', id);
  };

  const handleDeliveryDateChange = (dateStr: string) => {
    setState(prev => ({ ...prev, deliveryDate: dateStr, deliveryTime: '' }));
  };

  const handleDeliveryTimeChange = (timeStr: string) => {
    setState(prev => ({ ...prev, deliveryTime: timeStr }));
  };

  const jumpToTop = () => window.scrollTo({ top: 0, left: 0, behavior: 'smooth' });

  const nextStep = () => {
    if (isStoreClosedNow && state.current === STEPS.length - 1) {
      showToast(storeClosedToast || STORE_CLOSED_TOAST);
      return;
    }
    if (state.current === 0) {
      if (state.selectedQty === null || state.selectedColors.length === 0) {
        showToast(state.selectedQty === null ? 'กรุณาเลือกจำนวนดอกกุหลาบ' : 'กรุณาเลือกสีดอกกุหลาบอย่างน้อย 1 สี');
        return;
      }
    } else if (state.current === 1) {
      if (state.selectedLayers.length === 0) {
        showToast('กรุณาเลือกรองช่ออย่างน้อย 1 แบบ');
        return;
      }
    } else if (state.current === 2) {
      if (!state.selectedPaper || !state.selectedShape) {
        showToast(!state.selectedPaper ? 'กรุณาเลือกกระดาษห่อช่อดอกไม้' : 'กรุณาเลือกรูปทรงการห่อ');
        return;
      }
    } else if (state.current === 4) {
      const minDelivery = getTodayStr();
      if (!state.customerName.trim() || !state.customerLineId.trim() || (state.deliveryMethod === 'delivery' && !state.customerAddress.trim()) || !state.deliveryDate || !state.deliveryTime) {
        showToast('กรุณากรอกข้อมูลที่จำเป็นให้ครบถ้วน');
        return;
      }
      if (state.deliveryDate < minDelivery) {
        showToast('กรุณาเลือกวันที่ตั้งแต่วันนี้เป็นต้นไป');
        return;
      }
      const todayStr = getTodayStr();
      const tomorrowStr = getTomorrowStr();
      if (state.deliveryDate === tomorrowStr && state.deliveryTime < '09:00') {
        showToast('หากจัดส่งวันพรุ่งนี้ กรุณาเลือกเวลารับตั้งแต่ 09:00 น. เป็นต้นไป');
        return;
      }
      if (state.deliveryDate === todayStr) {
        const minTimeForToday = getMinDeliveryTime(todayStr, minDateTime, tomorrowStr);
        if (state.deliveryTime < minTimeForToday) {
          showToast(`หากจัดส่งวันนี้ กรุณาเลือกเวลารับตั้งแต่ ${minTimeForToday} น. เป็นต้นไป`);
          return;
        }
      }
    }

    if (state.current < STEPS.length - 1) {
      setState(prev => ({
        ...prev,
        current: prev.current + 1,
        maxStepReached: Math.max(prev.maxStepReached, prev.current + 1)
      }));
      setTimeout(jumpToTop, 0);
    } else {
      setShowReceipt(true);
    }
  };

  const prevStep = () => {
    if (state.current > 0) {
      setState(prev => ({ ...prev, current: prev.current - 1 }));
    }
  };

  const saveToCartOnly = () => {
    if (isStoreClosedNow) {
      showToast(storeClosedToast || STORE_CLOSED_TOAST);
      return;
    }
    const editingId = window.localStorage.getItem('editing_cart_id');
    
    if (editingId) {
      window.localStorage.removeItem('editing_cart_id');
      window.localStorage.removeItem(STORAGE_KEY);
      router.push('/cart');
      return;
    }

    if (presetProduct && presetProduct.readyToShip && Number(presetProduct.stockQuantity || 0) <= 0) {
      showToast('สินค้าหมดชั่วคราว');
      return;
    }

    const total = calculateTotalPrice();
    const colorNames = state.selectedColors.map(id => ROSE_COLORS.find(x => x.id === id)?.name).join(', ');
    const customItem = {
      id: 'custom_' + Date.now(),
      type: 'glitter_rose',
      name: 'ช่อกุหลาบกริตเตอร์ (' + (state.selectedQty || 0) + ' ดอก)',
      price: total,
      qty: 1,
      details: 'สี: ' + colorNames,
      coverImage: presetProduct?.coverImage || '',
      presetId: presetProduct?.id || null,
      readyToShip: Boolean(presetProduct?.readyToShip),
      stockQuantity: Number(presetProduct?.stockQuantity || 0),
      config: {
        ...state,
        shippingFee: state.deliveryMethod === 'delivery' ? 10 : 0,
        customerAddress: state.deliveryMethod === 'pickup' ? 'รับเองที่ นก8A' : state.customerAddress,
        productCoverImage: presetProduct?.coverImage || ''
      }
    };

    try {
      const cart = JSON.parse(window.localStorage.getItem(CART_KEY) || '[]');
      cart.push(customItem);
      window.localStorage.setItem(CART_KEY, JSON.stringify(cart));
    } catch(e) {
      window.localStorage.setItem(CART_KEY, JSON.stringify([customItem]));
    }

    window.localStorage.removeItem(STORAGE_KEY);
    syncUserCartItems();
    setShowReceipt(false);
    sessionStorage.setItem('order_success_toast', '1');
    router.push('/cart');
  };

  const getSummaryItems = () => {
    const items = [];
    if (state.selectedQty || state.selectedColors.length > 0) {
      let label = state.selectedQty ? `${state.selectedQty} ดอก` : '';
      if (state.selectedColors.length > 0) {
        const names = state.selectedColors.map(id => ROSE_COLORS.find(c => c.id === id)?.name).join(', ');
        if (label) label += ' · ';
        label += names;
      }
      items.push({ label });
    }
    if (state.selectedLayers.length > 0) {
      const names = state.selectedLayers.map(id => ROSE_LAYERS.find(c => c.id === id)?.name).join(', ');
      let label = names;
      const layerUnitPrice = getLayerExtraPrice(state.selectedQty);
      if (state.selectedLayers.length > 1 && layerUnitPrice > 0) {
        label += ` (+${(state.selectedLayers.length - 1) * layerUnitPrice} ฿)`;
      }
      items.push({ label });
    }
    if (state.selectedPaper || state.selectedShape) {
      let label = '';
      if (state.selectedPaper) {
        const pName = ROSE_PAPERS.find(c => c.id === state.selectedPaper)?.name || '';
        label += pName ? (pName.startsWith('กระดาษ') ? pName : 'กระดาษ' + pName) : '';
      }
      if (state.selectedShape) {
        const sName = ROSE_SHAPES.find(c => c.id === state.selectedShape)?.name || '';
        label += (label ? ' · ' : '') + 'ทรง' + sName;
      }
      items.push({ label });
    }
    if (state.selectedDecorations.length > 0) {
      const names = state.selectedDecorations.map(id => {
        const name = ROSE_DECORATIONS.find(c => c.id === id)?.name;
        if (id === 'ribbon_jfy_clear') {
          const v = RIBBON_JFY_CLEAR_VARIANTS.find(item => item.id === state.selectedRibbonJfyClearVariant);
          return v ? v.label : (name || id);
        }
        if (id === 'ribbon_jfy_solid') {
          const v = RIBBON_JFY_SOLID_VARIANTS.find(item => item.id === state.selectedRibbonJfySolidVariant);
          return v ? v.label : (name || id);
        }
        if (id === 'message_card') {
          const v = MESSAGE_CARD_VARIANTS.find(item => item.id === state.selectedMessageCardVariant);
          return v ? `${name} (${v.label})` : (name || id);
        }
        return name || id;
      }).join(', ');
      const totalExtra = state.selectedDecorations.reduce((acc, id) => {
        const item = ROSE_DECORATIONS.find(c => c.id === id);
        return acc + (item ? item.price : 0);
      }, 0);
      let label = names;
      if (totalExtra > 0) label += ` (+${totalExtra} ฿)`;
      items.push({ label });
    }
    return items;
  };

  const availableShapes = state.selectedQty && state.selectedQty < 10 
    ? ROSE_SHAPES.filter(c => c.id !== 'bouquet_triangle' && c.id !== 'bouquet_rectangle') 
    : ROSE_SHAPES;

  const minDelivery = getTodayStr();
  const tomorrowStr = getTomorrowStr();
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
  const initialMinTime = getMinDeliveryTime(state.deliveryDate, minDateTime, tomorrowStr);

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
          <button className="back-btn-circle" onClick={() => window.history.length > 1 ? router.back() : router.push('/')}>
            <svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5">
              <path d="M15 18l-6-6 6-6" />
            </svg>
          </button>
          <Link href="/" className="nav-logo" style={{ position: 'absolute', left: '50%', transform: 'translateX(-50%)', whiteSpace: 'nowrap' }}>
            &quot;Bear has flower&quot;
          </Link>
        </div>
      </nav>

      <div className="page-wrap">
        <div className="page-heading">
          <h1>&quot;Glitter Rose&quot;</h1>
          <p className="subtitle">ออกแบบดอกกุหลาบกลิตเตอร์ของคุณ</p>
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

        {/* Stepper */}
        <div className="stepper-outer">
          <div className="stepper-container" id="stepper">
            <div className="stepper-line"></div>
            {STEPS.map((step, i) => (
              <div 
                key={i} 
                className={`step ${i === state.current ? 'active' : ''} ${i < state.current || (i < state.maxStepReached && i !== state.current) ? 'done' : ''}`}
                onClick={() => {
                  if (i <= state.maxStepReached && i !== state.current) updateField('current', i);
                }}
              >
                <div className="step-circle">{i + 1}</div>
                <span className={`step-label ${step.name === 'Decorations' ? 'step-label-no-wrap' : ''}`}>{step.name}</span>
              </div>
            ))}
          </div>
        </div>

        {/* Order Summary */}
        <div className="order-summary" id="order-summary">
          <span className="summary-label">สินค้าที่เลือก</span>
          <div className="summary-chips" id="summary-chips">
            {getSummaryItems().length === 0 ? (
              <span className="summary-empty">ยังไม่ได้เลือกสินค้า...</span>
            ) : (
              getSummaryItems().map((item, idx) => (
                <span key={idx} className="summary-chip">
                  {item.label}
                </span>
              ))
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
            ราคา: <strong id="desktop-price-val" style={{ color: 'var(--rose-gold)', fontSize: '1.4rem' }}>{totalPrice.toLocaleString()}</strong> บาท
          </div>
          <div className="btn-group">
            <button className="btn-back" style={{ visibility: state.current === 0 ? 'hidden' : 'visible' }} onClick={prevStep}>ก่อนหน้า</button>
            <button
              className="btn-next"
              onClick={nextStep}
              disabled={isStoreClosedNow && state.current === STEPS.length - 1}
              style={{
                opacity: isStoreClosedNow && state.current === STEPS.length - 1 ? 0.5 : 1,
                cursor: isStoreClosedNow && state.current === STEPS.length - 1 ? 'not-allowed' : 'pointer',
              }}
            >
              {state.current === STEPS.length - 1 ? 'เพิ่มลงตะกร้า' : 'ถัดไป'}
            </button>
          </div>
        </div>

        {/* Main Box Area */}
        <div className="main-box" id="main-box" style={{ justifyContent: 'flex-start' }}>
          
          {/* STEP 1: Rose */}
          {state.current === 0 && (
            <>
              <div className="qty-header">
                <h3>เลือกจำนวนดอกกุหลาบ</h3>
                <p>กรุณาเลือกจำนวนที่ต้องการ</p>
              </div>

              <div className={`custom-dropdown ${dropdownOpen ? 'open' : ''}`} id="qty-dropdown">
                <div className="dropdown-header" onClick={() => setDropdownOpen(!dropdownOpen)}>
                  <span>
                    {state.selectedQty ? (
                      <span style={{ color: 'var(--deep-brown)' }}><b>{state.selectedQty} ดอก</b> &nbsp;—&nbsp; {state.basePrice.toLocaleString()} บาท</span>
                    ) : 'ระบุจำนวนที่ท่านต้องการ'}
                  </span>
                  <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round"><path d="m6 9 6 6 6-6"/></svg>
                </div>
                <div className="dropdown-list">
                  {ROSE_PRICES.map(item => (
                    <div 
                      key={item.qty} 
                      className={`dropdown-item ${state.selectedQty === item.qty ? 'selected' : ''}`}
                      onClick={() => selectQty(item.qty, item.price)}
                    >
                      <span>{item.qty} ดอก</span>
                      <span className="dropdown-price">{item.price.toLocaleString()} ฿</span>
                    </div>
                  ))}
                </div>
              </div>

              <div id="qty-warning" style={{ marginTop: '12px', fontSize: '0.8rem', color: '#e53935', fontWeight: 600, display: (state.selectedQty === 40 || state.selectedQty === 50) ? 'block' : 'none' }}>
                * ต้องสั่งล่วงหน้าอย่างน้อย 3 วัน (เนื่องจากดอกไม้มีจำนวน {state.selectedQty} ดอก)
              </div>

              <div style={{ width: '100%', borderTop: '1px dashed var(--glass-border)', margin: '32px 0 12px' }}></div>

              <div className="qty-header">
                <h3>เลือกสีดอกกุหลาบ</h3>
                <p>สามารถเลือกได้มากกว่า 1 สี</p>
              </div>
              <div className="color-grid" id="color-grid">
                {ROSE_COLORS.map(c => (
                  <div 
                    key={c.id} 
                    className={`color-card ${state.selectedColors.includes(c.id) ? 'selected' : ''}`} 
                    onClick={() => toggleArraySelection('selectedColors', c.id)}
                  >
                    <div className="color-swatch" style={{ overflow: 'hidden', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
                      <img src={c.img} alt={c.name} style={{ width: '100%', height: '100%', objectFit: 'cover', borderRadius: 'inherit' }} />
                    </div>
                    <span className="color-name">{c.name}</span>
                  </div>
                ))}
              </div>
            </>
          )}

          {/* STEP 2: Secondary Layer */}
          {state.current === 1 && (() => {
            const layerPrice = getLayerExtraPrice(state.selectedQty);
            const priceNote = layerPrice === 0 ? 'เลือกฟรีทั้งหมด (ไม่มีค่าใช้จ่ายเพิ่ม)' : `เลือกฟรี 1 อัน (ชิ้นถัดไป +${layerPrice} บาท/อัน)`;
            return (
              <>
                <div className="qty-header">
                  <h3>เลือกรองช่อ</h3>
                  <p>{priceNote}</p>
                </div>
                <div className="color-grid" id="layer-grid" style={{ marginTop: '20px' }}>
                  {ROSE_LAYERS.map(c => (
                    <div 
                      key={c.id} 
                      className={`color-card ${state.selectedLayers.includes(c.id) ? 'selected' : ''}`} 
                      onClick={() => toggleArraySelection('selectedLayers', c.id)}
                    >
                      <div className="color-swatch" style={{ overflow: 'hidden', display: 'flex', alignItems: 'center', justifyContent: 'center', background: 'var(--warm-white)', border: '1px solid var(--glass-border)' }}>
                        {c.img && <img src={c.img} alt={c.name} style={{ width: '100%', height: '100%', objectFit: 'cover', borderRadius: 'inherit' }} />}
                      </div>
                      <span className="color-name" style={{ textTransform: 'none', fontSize: '.8rem' }}>{c.name}</span>
                    </div>
                  ))}
                </div>
              </>
            );
          })()}

          {/* STEP 3: Paper and Shape */}
          {state.current === 2 && (
            <>
              <div className="qty-header">
                <h3>เลือกกระดาษห่อ</h3>
                <p>เลือกรูปแบบกระดาษห่อให้ช่อดอกไม้ของคุณ</p>
              </div>
              <div className="color-grid" id="paper-grid" style={{ marginTop: '20px' }}>
                {ROSE_PAPERS.map(c => (
                  <div 
                    key={c.id} 
                    className={`color-card ${state.selectedPaper === c.id ? 'selected' : ''}`} 
                    onClick={() => selectPaper(c.id)}
                  >
                    <div className="color-swatch" style={{ overflow: 'hidden', display: 'flex', alignItems: 'center', justifyContent: 'center', background: 'var(--warm-white)', border: '1px solid var(--glass-border)' }}>
                      {c.img && <img src={c.img} alt={c.name} style={{ width: '100%', height: '100%', objectFit: 'cover', borderRadius: 'inherit' }} />}
                    </div>
                    <span className="color-name" style={{ textTransform: 'none', fontSize: '.8rem' }}>{c.name}</span>
                  </div>
                ))}
              </div>

              <div style={{ width: '100%', borderTop: '1px dashed var(--glass-border)', margin: '32px 0 12px' }}></div>

              <div className="qty-header" id="shape-section">
                <h3>เลือกรูปทรงห่อ</h3>
                <p>เลือกรูปทรงในการห่อช่อดอกไม้</p>
              </div>
              <div className="color-grid" id="shape-grid" style={{ marginTop: '20px' }}>
                {availableShapes.map(c => (
                  <div 
                    key={c.id} 
                    className={`color-card ${state.selectedShape === c.id ? 'selected' : ''}`} 
                    onClick={() => selectShape(c.id)}
                  >
                    <div className="color-swatch" style={{ overflow: 'hidden', display: 'flex', alignItems: 'center', justifyContent: 'center', background: 'var(--warm-white)', border: '1px solid var(--glass-border)' }}>
                      {c.img && <img src={c.img} alt={c.name} style={{ width: '100%', height: '100%', objectFit: 'cover', borderRadius: 'inherit' }} />}
                    </div>
                    <span className="color-name" style={{ textTransform: 'none', fontSize: '.8rem', marginBottom: '4px' }}>{c.name}</span>
                    {c.price > 0 && <span style={{ fontSize: '.7rem', fontWeight: 700, color: 'var(--rose-gold)', background: 'rgba(201,149,107,0.1)', padding: '2px 10px', borderRadius: '12px', letterSpacing: '.02em' }}>+{c.price} ฿</span>}
                  </div>
                ))}
              </div>
            </>
          )}

          {/* STEP 4: Decorations */}
          {state.current === 3 && (() => {
            const freeDecors = ROSE_DECORATIONS.filter(c => c.price === 0);
            const paidDecors = ROSE_DECORATIONS.filter(c => c.price > 0);
            return (
              <>
                <div className="qty-header">
                  <h3>เลือกการตกแต่ง</h3>
                  <p>เพิ่มความสวยงามให้ช่อดอกไม้ของคุณ (เลือกได้หลายแบบ หรือไม่รับก็ได้)</p>
                </div>
                
                <div style={{ marginTop: '20px', textAlign: 'left', width: '100%' }}>
                  <div style={{ fontSize: '.9rem', fontWeight: 600, color: 'var(--deep-brown)', marginBottom: '12px', display: 'flex', alignItems: 'center', gap: '6px' }}>
                    อุปกรณ์ตกแต่งฟรี
                  </div>
                  <div className="color-grid" id="decor-free-grid">
                    {freeDecors.map(c => (
                      <div
                        key={c.id}
                        className={`color-card decor-card ${state.selectedDecorations.includes(c.id) ? 'selected' : ''} ${openDecorationDropdown === c.id ? 'dropdown-active' : ''}`}
                        onClick={() => toggleArraySelection('selectedDecorations', c.id)}
                      >
                        <div className="color-swatch" style={{ overflow: 'hidden', display: 'flex', alignItems: 'center', justifyContent: 'center', background: 'var(--warm-white)', border: '1px solid var(--glass-border)' }}>
                          {c.img && <img src={c.img} alt={c.name} style={{ width: '100%', height: '100%', objectFit: 'cover', borderRadius: 'inherit' }} />}
                        </div>
                        <span className="color-name" style={{ textTransform: 'none', fontSize: '.8rem', marginBottom: '4px' }}>{c.name}</span>
                        <span style={{ fontSize: '.7rem', fontWeight: 700, color: '#4caf50', background: '#e8f5e9', padding: '2px 10px', borderRadius: '12px', letterSpacing: '.02em' }}>ฟรี</span>
                      </div>
                    ))}
                  </div>
                </div>

                <div style={{ width: '100%', borderTop: '1px dashed var(--glass-border)', margin: '30px 0 20px' }}></div>

                <div style={{ textAlign: 'left', width: '100%' }}>
                  <div style={{ fontSize: '.9rem', fontWeight: 600, color: 'var(--deep-brown)', marginBottom: '12px', display: 'flex', alignItems: 'center', gap: '6px' }}>
                    <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round"><circle cx="12" cy="12" r="10"/><line x1="12" y1="8" x2="12" y2="16"/><line x1="8" y1="12" x2="16" y2="12"/></svg>เพิ่มเติม (มีค่าบริการ)
                  </div>
                  <div className="color-grid" id="decor-paid-grid">
                    {paidDecors.map(c => (
                      <div
                        key={c.id}
                        className={`color-card decor-card ${state.selectedDecorations.includes(c.id) ? 'selected' : ''} ${openDecorationDropdown === c.id ? 'dropdown-active' : ''}`}
                        onClick={() => toggleArraySelection('selectedDecorations', c.id)}
                      >
                        <div className="color-swatch" style={{ overflow: 'hidden', display: 'flex', alignItems: 'center', justifyContent: 'center', background: 'var(--warm-white)', border: '1px solid var(--glass-border)' }}>
                          {c.img && <img src={c.img} alt={c.name} style={{ width: '100%', height: '100%', objectFit: 'cover', borderRadius: 'inherit' }} />}
                        </div>
                        {(c.id === 'ribbon_jfy_clear' || c.id === 'ribbon_jfy_solid' || c.id === 'message_card') ? (
                          <div className={`ribbon-variant-dropdown ${openDecorationDropdown === c.id ? 'open' : ''}`} onClick={(e) => e.stopPropagation()}>
                            <button
                              type="button"
                              className="color-name ribbon-variant-trigger"
                              onClick={c.id === 'ribbon_jfy_clear' ? toggleRibbonJfyClearDropdown : c.id === 'ribbon_jfy_solid' ? toggleRibbonJfySolidDropdown : toggleMessageCardDropdown}
                              aria-expanded={openDecorationDropdown === c.id}
                            >
                              <span>{state.selectedDecorations.includes(c.id) ? (
                                c.id === 'ribbon_jfy_clear'
                                  ? getRibbonJfyClearVariantLabel(state.selectedRibbonJfyClearVariant)
                                  : c.id === 'ribbon_jfy_solid'
                                  ? getRibbonJfySolidVariantLabel(state.selectedRibbonJfySolidVariant)
                                  : getMessageCardVariantLabel(state.selectedMessageCardVariant)
                              ) : c.name}</span>
                              <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round">
                                <path d="m6 9 6 6 6-6" />
                              </svg>
                            </button>
                            <div className="ribbon-variant-menu">
                              {(c.id === 'ribbon_jfy_clear' ? RIBBON_JFY_CLEAR_VARIANTS : c.id === 'ribbon_jfy_solid' ? RIBBON_JFY_SOLID_VARIANTS : MESSAGE_CARD_VARIANTS).map(option => (
                                <button
                                  key={option.id}
                                  type="button"
                                  className={`color-name ribbon-variant-option ${
                                    (c.id === 'ribbon_jfy_clear'
                                      ? state.selectedRibbonJfyClearVariant
                                      : c.id === 'ribbon_jfy_solid'
                                      ? state.selectedRibbonJfySolidVariant
                                      : state.selectedMessageCardVariant) === option.id ? 'selected' : ''
                                  }`}
                                  onClick={() => c.id === 'ribbon_jfy_clear'
                                    ? selectRibbonJfyClearVariant(option.id)
                                    : c.id === 'ribbon_jfy_solid'
                                    ? selectRibbonJfySolidVariant(option.id)
                                    : selectMessageCardVariant(option.id)}
                                >
                                  {option.label}
                                </button>
                              ))}
                            </div>
                          </div>
                        ) : (
                          <span className="color-name" style={{ textTransform: 'none', fontSize: '.8rem', marginBottom: '4px' }}>{c.name}</span>
                        )}
                        <span style={{ fontSize: '.7rem', fontWeight: 700, color: 'var(--rose-gold)', background: 'rgba(201,149,107,0.1)', padding: '2px 10px', borderRadius: '12px', letterSpacing: '.02em' }}>+{c.price} ฿</span>
                      </div>
                    ))}
                  </div>
                </div>
              </>
            );
          })()}

          {/* STEP 5: Address */}
          {state.current === 4 && (
            <div id="step5-customer" style={{ width: '100%' }}>
              <div className="qty-header">
                <h3>ข้อมูลการจัดส่ง</h3>
                <p>กรอกข้อมูลสำหรับการจัดส่งดอกไม้</p>
              </div>
              
              <div style={{ width: '100%', marginTop: '20px' }}>
                <div className="form-group">
                  <label>ชื่อผู้รับ <span style={{ color: '#e53935' }}>*</span></label>
                  <input type="text" id="ipt-name" placeholder="ชื่อ" value={state.customerName} onChange={e => updateField('customerName', e.target.value)} style={{ fontSize: '16px' }} />
                </div>
                
                <div className="form-group">
                  <label>ไอดีไลน์ <span style={{ color: '#e53935' }}>*</span></label>
                  <input type="text" id="ipt-line-id" placeholder="กรอกไอดีไลน์สำหรับติดต่อ" value={state.customerLineId} onChange={e => updateField('customerLineId', e.target.value)} style={{ fontSize: '16px' }} />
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
                      <span className="delivery-method-sub">ค่าส่ง +10 บาท</span>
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
                    <textarea id="ipt-address" placeholder="ชื่อหอ.." value={state.customerAddress} onChange={e => updateField('customerAddress', e.target.value)} style={{ fontSize: '16px' }}></textarea>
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
                    <label>วันที่ที่ต้องการรับสินค้า <span style={{ color: '#e53935' }}>*</span></label>
                    <DatePicker
                      id="ipt-date"
                      placeholder="เลือกวันที่"
                      value={state.deliveryDate || undefined}
                      minDate={minDelivery}
                      minDateTime={minDateTime}
                      onChange={handleDeliveryDateChange}
                      style={deliveryInputStyle}
                    />
                  </div>

                  <div className="form-group">
                    <label>เวลาที่ต้องการรับสินค้า <span style={{ color: '#e53935' }}>*</span></label>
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
                  <span id="delivery-warning" style={{ fontSize: '.75rem', color: 'red', marginTop: '6px', display: 'block', lineHeight: '1.4' }}>
                    {presetProduct?.readyToShip
                      ? ''
                      : presetProduct?.badge
                        ? getDeliveryAdvanceWarningText(presetProduct.badge, { prefix: '* กรุณา' })
                        : state.selectedQty && state.selectedQty >= 30
                          ? `* ต้องสั่งล่วงหน้าอย่างน้อย ${state.selectedQty >= 40 ? '3' : '2'} วัน (เนื่องจากดอกไม้มีจำนวน ${state.selectedQty} ดอก)`
                          : '* กรุณาสั่งล่วงหน้าอย่างน้อย 1 วัน'}
                  </span>
                  {deliveryHelperText && (
                    <span style={{ fontSize: '.75rem', color: 'var(--mid-brown)', marginTop: '6px', display: 'block', lineHeight: '1.4' }}>
                      {deliveryHelperText}
                    </span>
                  )}
                </div>
                
                <div className="form-group">
                  <label>รายละเอียดเพิ่มเติม (ถ้ามี)</label>
                  <textarea id="ipt-note" placeholder="เช่น ฝากเขียนการ์ด เขียนว่า..." value={state.additionalNote} onChange={e => updateField('additionalNote', e.target.value)} style={{ fontSize: '16px' }}></textarea>
                </div>
              </div>
            </div>
          )}

        </div>
      </div>

      {/* Sticky Bottom Bar (Mobile) */}
      <div className="sticky-bottom" id="sticky-bottom">
        <div className="sticky-price">
          <span id="sticky-price-val">{totalPrice.toLocaleString()}</span><small>บาท</small>
        </div>
        <div className="sticky-btn-row">
          <button className="sticky-prev" style={{ visibility: state.current === 0 ? 'hidden' : 'visible' }} onClick={prevStep}>←</button>
          <button
            className="sticky-next"
            onClick={nextStep}
            disabled={isStoreClosedNow && state.current === STEPS.length - 1}
            style={{
              opacity: isStoreClosedNow && state.current === STEPS.length - 1 ? 0.5 : 1,
              cursor: isStoreClosedNow && state.current === STEPS.length - 1 ? 'not-allowed' : 'pointer',
            }}
          >
            {state.current === STEPS.length - 1 ? 'เพิ่มลงตะกร้า' : 'ถัดไป'}
          </button>
        </div>
      </div>

      {/* Receipt Modal */}
      {showReceipt && (
        <div className="receipt-modal show" id="receipt-modal">
          <div className="drawer-backdrop" onClick={() => setShowReceipt(false)}></div>
          <div className="receipt-card" id="receipt-card">
            <div className="receipt-header">
              <h2>Glitter Rose</h2>
              <p>ออเดอร์ #GR{String(Math.floor(Math.random() * 899999 + 100000))}</p>
            </div>
            
            <div className="r-row bold" style={{ marginTop: 0 }}>
              <span>กุหลาบ {state.selectedQty} ดอก</span><span>{state.basePrice.toLocaleString()} ฿</span>
            </div>
            <div className="r-row" style={{ color: 'var(--text-muted)' }}>
              <span>สี: {state.selectedColors.map(id => ROSE_COLORS.find(x => x.id === id)?.name).join(', ')}</span><span></span>
            </div>
            
            <div className="r-row bold">
              <span>รองช่อ</span>
              <span>
                {(() => {
                  const layerUnitPrice = getLayerExtraPrice(state.selectedQty);
                  const extra = state.selectedLayers.length > 1 && layerUnitPrice > 0 ? (state.selectedLayers.length - 1) * layerUnitPrice : 0;
                  return extra > 0 ? `+${extra.toLocaleString()} ฿` : 'ฟรี';
                })()}
              </span>
            </div>
            <div className="r-row" style={{ color: 'var(--text-muted)' }}>
              <span>{state.selectedLayers.map(id => ROSE_LAYERS.find(x => x.id === id)?.name).join(', ') || '-'}</span><span></span>
            </div>

            <div className="r-row bold">
              <span>กระดาษและทรงห่อ</span>
              <span>
                {(() => {
                  const shapePrice = ROSE_SHAPES.find(x => x.id === state.selectedShape)?.price || 0;
                  return shapePrice > 0 ? `+${shapePrice.toLocaleString()} ฿` : 'ฟรี';
                })()}
              </span>
            </div>
            <div className="r-row" style={{ color: 'var(--text-muted)' }}>
              <span>{(() => {
                const pName = ROSE_PAPERS.find(x => x.id === state.selectedPaper)?.name;
                const paperText = pName ? (pName.startsWith('กระดาษ') ? pName : 'กระดาษ' + pName) : '-';
                const sName = ROSE_SHAPES.find(x => x.id === state.selectedShape)?.name;
                const shapeText = sName ? 'ทรง' + sName : '-';
                return `${paperText} · ${shapeText}`;
              })()}</span><span></span>
            </div>

            <div className="r-row bold">
              <span>ของตกแต่ง</span>
              <span>
                {(() => {
                  const extra = state.selectedDecorations.reduce((acc, id) => {
                    const item = ROSE_DECORATIONS.find(x => x.id === id);
                    return acc + (item ? item.price : 0);
                  }, 0);
                  return extra > 0 ? `+${extra.toLocaleString()} ฿` : (state.selectedDecorations.length > 0 ? 'ฟรี' : '-');
                })()}
              </span>
            </div>
            <div className="r-row" style={{ color: 'var(--text-muted)' }}>
              <span>{state.selectedDecorations.length > 0 ? state.selectedDecorations.map(id => {
                const name = ROSE_DECORATIONS.find(x => x.id === id)?.name;
                if (id === 'ribbon_jfy_clear') {
                  const v = RIBBON_JFY_CLEAR_VARIANTS.find(item => item.id === state.selectedRibbonJfyClearVariant);
                  return v ? v.label : (name || id);
                }
                if (id === 'ribbon_jfy_solid') {
                  const v = RIBBON_JFY_SOLID_VARIANTS.find(item => item.id === state.selectedRibbonJfySolidVariant);
                  return v ? v.label : (name || id);
                }
                if (id === 'message_card') {
                  const v = MESSAGE_CARD_VARIANTS.find(item => item.id === state.selectedMessageCardVariant);
                  return v ? `${name} (${v.label})` : (name || id);
                }
                return name || id;
              }).join(', ') : '-'}</span><span></span>
            </div>

            <div className="r-row total">
              <span>ยอดชำระสุทธิ</span><span>{totalPrice.toLocaleString()} ฿</span>
            </div>

            <div className="r-info">
              <div style={{ marginBottom: '6px' }}><b>ผู้รับ:</b> {state.customerName}</div>
              <div style={{ marginBottom: '6px' }}><b>วิธีรับสินค้า:</b> {state.deliveryMethod === 'pickup' ? 'รับเองที่ นก8A (ฟรี)' : 'จัดส่ง (+10 บาท)'}</div>
              <div style={{ marginBottom: '6px' }}><b>ที่อยู่จัดส่ง:</b> {state.deliveryMethod === 'pickup' ? 'รับเองที่ นก8A' : state.customerAddress}</div>
              <div style={{ marginBottom: '6px' }}><b>จัดส่ง:</b> {state.deliveryDate} เวลา {state.deliveryTime} น.</div>
              {state.additionalNote && <div style={{ marginTop: '10px', borderTop: '1px dashed #ddd', paddingTop: '10px' }}><i>หมายเหตุ: {state.additionalNote}</i></div>}
            </div>

            <button
              className="btn-receipt"
              onClick={saveToCartOnly}
              disabled={isStoreClosedNow}
              style={{ opacity: isStoreClosedNow ? 0.5 : 1, cursor: isStoreClosedNow ? 'not-allowed' : 'pointer' }}
            >
              เพิ่มลงตะกร้า
            </button>
          </div>
        </div>
      )}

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
export default function GlitterRose() {
  return (
    <ToastProvider>
      <GlitterRoseContent />
    </ToastProvider>
  );
}

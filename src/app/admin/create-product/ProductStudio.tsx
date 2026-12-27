'use client';
import { useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import { auth, db } from '@/lib/firebase';
import { onAuthStateChanged } from 'firebase/auth';
import { checkIsAdmin } from '@/lib/admin';
import { collection, addDoc, serverTimestamp, doc, updateDoc, deleteDoc, getDoc, getDocs, orderBy, query } from 'firebase/firestore';

type ProductStudioPageProps = {
  forceManageMode?: boolean;
  initialProductType?: ProductStudioType;
};

type ProductStudioType = 'glitter_rose' | 'velvet_flower' | 'artificial_flowers' | 'Money_Bouquet' | 'Design_flower' | 'design_flower';

export function ProductStudioPage({ forceManageMode = false, initialProductType }: ProductStudioPageProps) {
  const router = useRouter();
  const EDIT_KEY = 'bear_flower_edit_product';
  const EDIT_ID_KEY = 'bear_flower_edit_product_id';
  const EDIT_TYPE_KEY = 'bear_flower_edit_product_type';

  const detectProductStudioType = (product: Record<string, any> | null): ProductStudioType => {
    if (!product) return 'glitter_rose';

    const searchableText = [
      product.category,
      product.name,
      product.description,
      product.badge,
    ]
      .filter(Boolean)
      .join(' ')
      .toLowerCase();

    if (
      product.type === 'Money_Bouquet' ||
      product.productType === 'Money_Bouquet' ||
      product.category === 'money_bouquet' ||
      searchableText.includes('ธนบัตร')
    ) {
      return 'Money_Bouquet';
    }

    if (
      product.id === 'UkaRyv67YDnCfTkud7EE' ||
      product.isReference === true ||
      product.reference === true ||
      product.hideFromHome === true ||
      product.type === 'Design_flower' ||
      product.type === 'design_flower' ||
      product.productType === 'Design_flower' ||
      product.productType === 'design_flower' ||
      product.category === 'reference' ||
      product.category === 'design_flower' ||
      searchableText.includes('reference') ||
      searchableText.includes('ตาม reference')
    ) {
      return 'Design_flower';
    }

    if (
      searchableText.includes('velvet') ||
      searchableText.includes('ลวด') ||
      searchableText.includes('กำมะหยี่')
    ) {
      return 'velvet_flower';
    }

    if (product.Artificial_flowers) return 'artificial_flowers';
    if (searchableText.includes('ประดิษฐ์') || searchableText.includes('artificial')) return 'artificial_flowers';

    if (product.type === 'velvet_flower' || product.productType === 'velvet_flower') return 'velvet_flower';
    if (product.type === 'artificial_flowers' || product.productType === 'artificial_flowers') return 'artificial_flowers';
    if (product.type === 'glitter_rose' || product.productType === 'glitter_rose') return 'glitter_rose';

    return 'glitter_rose';
  };

  const getInitialSelectedType = () => {
    if (typeof window === 'undefined' || forceManageMode) return null;
    if (initialProductType) return initialProductType;

    const params = new URLSearchParams(window.location.search);
    const queryType = params.get('type');
    const storedType = sessionStorage.getItem(EDIT_TYPE_KEY);
    const editRaw = sessionStorage.getItem(EDIT_KEY);
    const isEditQuery = params.get('edit') === 'true';
    if (!isEditQuery) return null;

    if (queryType === 'velvet_flower' || queryType === 'glitter_rose' || queryType === 'artificial_flowers' || queryType === 'Money_Bouquet' || queryType === 'Design_flower' || queryType === 'design_flower') return queryType as ProductStudioType;
    if (storedType === 'velvet_flower' || storedType === 'glitter_rose' || storedType === 'artificial_flowers' || storedType === 'Money_Bouquet' || storedType === 'Design_flower' || storedType === 'design_flower') return storedType as ProductStudioType;

    if (editRaw) {
      try {
        const product = JSON.parse(editRaw);
        return detectProductStudioType(product);
      } catch (err) {
        console.error('Failed to detect edit product type', err);
      }
    }
    return 'glitter_rose';
  };

  const [user, setUser] = useState<any>(null);
  const [isAdminUser, setIsAdminUser] = useState<boolean | null>(null);
  const [loading, setLoading] = useState(true);
  const [selectedType, setSelectedType] = useState<string | null>(getInitialSelectedType);
  const [viewMode, setViewMode] = useState<'select' | 'form' | 'manage'>(() => {
    if (forceManageMode) return 'manage';
    if (initialProductType) return 'form';
    if (typeof window === 'undefined') return 'select';

    const params = new URLSearchParams(window.location.search);
    const isManageQuery = params.get('manage') === 'true';
    const isEditQuery = params.get('edit') === 'true';

    if (isManageQuery) return 'manage';
    if (isEditQuery) return 'form';
    return 'select';
  });
  const [manageProducts, setManageProducts] = useState<any[]>([]);
  const [manageLoading, setManageLoading] = useState(false);
  const [manageCategoryFilter, setManageCategoryFilter] = useState<string>('all');

  const manageCategoryOptions = [
    { key: 'all', label: 'ทั้งหมด' },
    { key: 'recommended', label: 'สินค้าแนะนำ' },
    { key: 'glitter_rose', label: 'กุหลาบกลิตเตอร์' },
    { key: 'velvet_flower', label: 'ดอกไม้ลวดกำมะหยี่' },
    { key: 'artificial_flowers', label: 'ดอกไม้ประดิษฐ์' },
    { key: 'Money_Bouquet', label: 'ดอกไม้ธนบัตร' },
    { key: 'Design_flower', label: 'ช่อตาม Reference' },
  ];

  const manageRecommendedCount = manageProducts.filter((product) => Boolean(product.isRecommended)).length;

  const manageCategoryCounts = manageProducts.reduce<Record<string, number>>((acc, product) => {
    const key = detectProductStudioType(product);
    acc[key] = (acc[key] || 0) + 1;
    return acc;
  }, { recommended: manageRecommendedCount });

  const filteredManageProducts = manageCategoryFilter === 'all'
    ? manageProducts
    : manageCategoryFilter === 'recommended'
      ? manageProducts.filter((product) => Boolean(product.isRecommended))
      : manageProducts.filter((product) => detectProductStudioType(product) === manageCategoryFilter);

  useEffect(() => {
    if (forceManageMode) {
      setViewMode('manage');
      setSelectedType(null);
      return;
    }

    if (initialProductType) {
      setSelectedType(initialProductType);
      setViewMode('form');
    }
  }, [forceManageMode, initialProductType]);

  // Auth & Admin check
  useEffect(() => {
    // Beautiful alerts/confirms initialization (similar to other admin pages)
    if (typeof window !== 'undefined') {
      (window as any).showBeautifulAlert = function (message: string, type: string = 'info', title: string = 'แจ้งเตือน') {
        return new Promise((resolve) => {
          const existing = document.getElementById('beautiful-alert-overlay');
          if (existing) existing.remove();

          const overlay = document.createElement('div');
          overlay.id = 'beautiful-alert-overlay';
          overlay.className = 'beautiful-alert-overlay';

          let icon = '🌸';
          if (type === 'success') icon = '✅';
          if (type === 'error') icon = '❌';
          if (type === 'warning') icon = '⚠️';

          overlay.innerHTML = `
            <div class="beautiful-alert-modal">
              <div class="beautiful-alert-icon ${type}">${icon}</div>
              <h3 class="beautiful-alert-title">${title}</h3>
              <p class="beautiful-alert-message">${message}</p>
              <div class="beautiful-alert-buttons">
                <button class="beautiful-alert-btn confirm-btn">ตกลง</button>
              </div>
            </div>
          `;

          document.body.appendChild(overlay);
          document.body.style.overflow = 'hidden';

          setTimeout(() => overlay.classList.add('active'), 10);

          const closeAlert = () => {
            overlay.classList.remove('active');
            overlay.classList.add('closing');
            document.body.style.overflow = '';
            setTimeout(() => {
              overlay.remove();
              resolve(true);
            }, 300);
          };

          overlay.querySelector('.confirm-btn')?.addEventListener('click', closeAlert);
          overlay.addEventListener('click', (e) => {
            if (e.target === overlay) closeAlert();
          });
        });
      };

      (window as any).showBeautifulConfirm = function (message: string, title: string = 'ยืนยัน') {
        return new Promise((resolve) => {
          const existing = document.getElementById('beautiful-alert-overlay');
          if (existing) existing.remove();

          const overlay = document.createElement('div');
          overlay.id = 'beautiful-alert-overlay';
          overlay.className = 'beautiful-alert-overlay';

          overlay.innerHTML = `
            <div class="beautiful-alert-modal">
              <div class="beautiful-alert-icon warning">❓</div>
              <h3 class="beautiful-alert-title">${title}</h3>
              <p class="beautiful-alert-message">${message}</p>
              <div class="beautiful-alert-buttons confirm-layout">
                <button class="beautiful-alert-btn cancel-btn">ยกเลิก</button>
                <button class="beautiful-alert-btn confirm-btn">ตกลง</button>
              </div>
            </div>
          `;

          document.body.appendChild(overlay);
          document.body.style.overflow = 'hidden';

          setTimeout(() => overlay.classList.add('active'), 10);

          const closeConfirm = (confirmed: boolean) => {
            overlay.classList.remove('active');
            overlay.classList.add('closing');
            document.body.style.overflow = '';
            setTimeout(() => {
              overlay.remove();
              resolve(confirmed);
            }, 300);
          };

          overlay.querySelector('.confirm-btn')?.addEventListener('click', () => closeConfirm(true));
          overlay.querySelector('.cancel-btn')?.addEventListener('click', () => closeConfirm(false));
          overlay.addEventListener('click', (e) => {
            if (e.target === overlay) closeConfirm(false);
          });
        });
      };
    }

    const unsubscribeAuth = onAuthStateChanged(auth, async (currentUser) => {
      if (currentUser) {
        setUser(currentUser);
        const hasAdmin = await checkIsAdmin(currentUser.uid, currentUser.displayName, currentUser.email);
        setIsAdminUser(hasAdmin);
      } else {
        setUser(null);
        setIsAdminUser(false);
      }
      setLoading(false);
    });

    return () => unsubscribeAuth();
  }, []);

  useEffect(() => {
    if (typeof window === 'undefined' || forceManageMode || initialProductType) return;

    const params = new URLSearchParams(window.location.search);
    const isEditOrManagePage = params.get('edit') === 'true' || params.get('manage') === 'true';
    if (isEditOrManagePage) return;

    sessionStorage.removeItem(EDIT_KEY);
    sessionStorage.removeItem(EDIT_ID_KEY);
    sessionStorage.removeItem(EDIT_TYPE_KEY);
  }, [forceManageMode, initialProductType]);

  useEffect(() => {
    if (isAdminUser !== true || viewMode !== 'manage') return;
    let active = true;
    setManageLoading(true);

    (async () => {
      try {
        const q = query(collection(db, 'products'), orderBy('createdAt', 'desc'));
        const snap = await getDocs(q);
        const items: any[] = [];
        snap.forEach((docSnap) => {
          const data: any = docSnap.data();
          if (docSnap.id === 'UkaRyv67YDnCfTkud7EE' && (!data.isReference || data.type !== 'Design_flower')) {
            updateDoc(doc(db, 'products', docSnap.id), {
              type: 'Design_flower',
              category: 'reference',
              isReference: true,
              hideFromHome: true
            }).catch(console.error);
            data.type = 'Design_flower';
            data.category = 'reference';
            data.isReference = true;
            data.hideFromHome = true;
          }
          items.push({ id: docSnap.id, ...data });
        });
        if (active) setManageProducts(items);
      } catch (e) {
        console.error('Failed to load products:', e);
      } finally {
        if (active) setManageLoading(false);
      }
    })();

    return () => {
      active = false;
    };
  }, [isAdminUser, viewMode]);

  useEffect(() => {
    if (typeof window === 'undefined' || isAdminUser !== true || viewMode !== 'form') return;

    const params = new URLSearchParams(window.location.search);
    const editId = sessionStorage.getItem(EDIT_ID_KEY);
    const hasKnownType = Boolean(
      params.get('type') ||
      sessionStorage.getItem(EDIT_TYPE_KEY) ||
      sessionStorage.getItem(EDIT_KEY)
    );

    if (!editId || hasKnownType) return;

    let active = true;
    (async () => {
      try {
        const snap = await getDoc(doc(db, 'products', editId));
        if (!active || !snap.exists()) return;

        const product = { id: snap.id, ...snap.data() };
        const productType = detectProductStudioType(product);
        sessionStorage.setItem(EDIT_KEY, JSON.stringify({ ...product, type: productType }));
        sessionStorage.setItem(EDIT_TYPE_KEY, productType);

        if (selectedType !== productType) {
          setSelectedType(productType);
        }
      } catch (err) {
        console.error('Failed to reload edit product type', err);
      }
    })();

    return () => {
      active = false;
    };
  }, [isAdminUser, viewMode, selectedType]);

  // Main interactive logic is loaded when option is selected
  useEffect(() => {
    const isValidType = selectedType === 'glitter_rose' || selectedType === 'velvet_flower' || selectedType === 'artificial_flowers' || selectedType === 'Money_Bouquet' || selectedType === 'Design_flower' || selectedType === 'design_flower';
    if (isAdminUser !== true || !isValidType || viewMode !== 'form') return;

    const script = document.createElement('script');
    script.innerHTML = `
      const PRODUCT_TYPE = '${selectedType}';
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

      const ROSE_SHAPES = [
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
        { id: 'crown', name: 'มงกุฎ', price: 15, img: '/images/Glitter Rose/มงกุฏ.jpg' },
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

      const steps = [
        { name: 'Rose', icon: '🌹', text: 'เลือกจำนวนดอกกุหลาบ' },
        { name: 'Secondary Layer', icon: '🌿', text: 'เลือกดอกไม้ประกอบ' },
        { name: 'Paper', icon: '📜', text: 'เลือกกระดาษห่อ' },
        { name: 'Decorations', icon: '✨', text: 'เลือกการตกแต่ง' },
        { name: 'Product Settings', icon: '🛍️', text: 'ข้อมูลและการแสดงผลสินค้า' },
      ];

      let current = 0;
      let selectedQty = null;
      let selectedColors = [];
      let selectedLayers = [];
      let selectedPaper = null;
      let selectedShape = null;
      let selectedDecorations = [];
      let selectedRibbonJfyClearVariant = null;
      let selectedRibbonJfySolidVariant = null;
      let selectedMessageCardVariant = null;
      let openVariantDropdown = null;
      let basePrice = 0;
      let maxStepReached = 0; 

      // Product fields
      const DELIVERY_BADGE_OPTIONS = [
        'ส่งใน 1 ชั่วโมง',
        'ส่งใน 2 ชั่วโมง',
        'ส่งใน 3 ชั่วโมง',
        'ส่งใน 4 ชั่วโมง',
        'ส่งใน 1 วัน',
        'ส่งใน 4 วัน',
      ];
      let productName = '';
      let productDesc = '';
      let productBadge = '';
      let productPrice = '';
      let productCoverImage = '';
      let productReadyToShip = false;
      let productStockQuantity = '';
      let productArtificialFlowers = false;
      let selectedFlowerTones = [];
      let selectedPaperTones = [];

      let editingProductId = null;
      const EDIT_KEY = 'bear_flower_edit_product';
      const EDIT_ID_KEY = 'bear_flower_edit_product_id';
      const EDIT_TYPE_KEY = 'bear_flower_edit_product_type';

      const STORAGE_KEY = 'bear_flower_create_prod_' + PRODUCT_TYPE;

      function getReadyToShipBadge() {
        const stock = parseInt(productStockQuantity, 10);
        return Number.isFinite(stock) && stock > 0 ? 'พร้อมส่ง ' + stock + ' ชิ้น' : 'พร้อมส่ง';
      }

      function getResolvedProductBadge() {
        if (productReadyToShip) return getReadyToShipBadge();
        return productBadge || DELIVERY_BADGE_OPTIONS[0];
      }

      function syncBadgeControl() {
        const badgeEl = document.getElementById('ipt-prod-badge');
        if (!badgeEl) return;
        const badgeButtons = document.querySelectorAll('[data-delivery-badge]');
        const readyPreview = document.getElementById('ready-badge-preview');

        if (productReadyToShip) {
          const badge = getReadyToShipBadge();
          badgeEl.value = badge;
          badgeButtons.forEach(function(btn) {
            btn.classList.remove('selected');
            btn.style.opacity = '0.45';
            btn.style.borderColor = 'var(--glass-border)';
            btn.style.background = '#fff';
            btn.style.boxShadow = 'none';
          });
          if (readyPreview) readyPreview.textContent = badge;
          return;
        }

        badgeEl.value = getResolvedProductBadge();
        badgeButtons.forEach(function(btn) {
          const isSelected = btn.dataset.deliveryBadge === badgeEl.value;
          btn.classList.toggle('selected', isSelected);
          btn.style.opacity = '1';
          btn.style.borderColor = isSelected ? 'var(--rose-gold)' : 'var(--glass-border)';
          btn.style.background = isSelected ? 'rgba(219,138,158,0.13)' : '#fff';
          btn.style.boxShadow = isSelected ? '0 8px 18px rgba(219,138,158,0.14)' : 'none';
        });
        if (readyPreview) readyPreview.textContent = 'พร้อมส่ง';
      }

      window.selectDeliveryBadge = function(value) {
        if (productReadyToShip) return;
        productBadge = value;
        syncBadgeControl();
        saveState();
      };

      function calculateTotalPrice() {
        let total = basePrice;
        const layerUnitPrice = getLayerExtraPrice();
        if (selectedLayers.length > 1 && layerUnitPrice > 0) {
          total += (selectedLayers.length - 1) * layerUnitPrice;
        }
        total += selectedDecorations.reduce((acc, id) => {
          const item = ROSE_DECORATIONS.find(x => x.id === id);
          return acc + (item ? item.price : 0);
        }, 0);
        if (selectedShape) {
          const shapeItem = ROSE_SHAPES.find(x => x.id === selectedShape);
          if (shapeItem && shapeItem.price) {
            total += shapeItem.price;
          }
        }
        return total;
      }

      function saveState() {
        const state = {
          current, maxStepReached, selectedQty, selectedColors, selectedLayers, selectedPaper,
          selectedShape, selectedDecorations, selectedRibbonJfyClearVariant, selectedRibbonJfySolidVariant, selectedMessageCardVariant, basePrice,
          productName, productDesc, productBadge, productPrice,
          productCoverImage: productCoverImage.startsWith('data:') ? '' : productCoverImage,
          productReadyToShip, productStockQuantity, productArtificialFlowers,
          selectedFlowerTones, selectedPaperTones
        };
        localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
      }

      function loadState() {
        const editRaw = sessionStorage.getItem(EDIT_KEY);
        if (editRaw) {
          try {
            const p = JSON.parse(editRaw);
            editingProductId = p.id || null;
            if (editingProductId) {
              sessionStorage.setItem(EDIT_ID_KEY, editingProductId);
            }
            sessionStorage.setItem(EDIT_TYPE_KEY, PRODUCT_TYPE);
            productName = p.name || '';
            productDesc = p.description || '';
            productBadge = DELIVERY_BADGE_OPTIONS.includes(p.badge) ? p.badge : DELIVERY_BADGE_OPTIONS[0];
            productPrice = p.price !== undefined ? String(p.price) : '';
            productCoverImage = p.coverImage || '';
            productReadyToShip = Boolean(p.readyToShip);
            productStockQuantity = p.stockQuantity !== undefined ? String(p.stockQuantity) : '';
            productArtificialFlowers = Boolean(p.Artificial_flowers);
            selectedFlowerTones = p.flowerTones || [];
            selectedPaperTones = p.paperTones || [];

            const cfg = p.config || {};
            selectedQty = cfg.selectedQty || null;
            selectedColors = cfg.selectedColors || [];
            selectedLayers = cfg.selectedLayers || [];
            selectedPaper = cfg.selectedPaper || null;
            selectedShape = cfg.selectedShape || null;
            selectedDecorations = cfg.selectedDecorations || [];
            selectedRibbonJfyClearVariant = cfg.selectedRibbonJfyClearVariant || null;
            selectedRibbonJfySolidVariant = cfg.selectedRibbonJfySolidVariant || null;
            selectedMessageCardVariant = cfg.selectedMessageCardVariant || null;
            basePrice = cfg.basePrice || 0;
            const isDirectType = PRODUCT_TYPE === 'velvet_flower' || PRODUCT_TYPE === 'artificial_flowers' || PRODUCT_TYPE === 'Money_Bouquet' || PRODUCT_TYPE === 'Design_flower' || PRODUCT_TYPE === 'design_flower';
            current = isDirectType ? 4 : 0;
            maxStepReached = isDirectType ? 4 : 4;
            saveState();
          } catch (err) {
            console.error('Failed to parse edit product', err);
          }
          sessionStorage.removeItem(EDIT_KEY);
        } else {
          const storedEditId = sessionStorage.getItem(EDIT_ID_KEY);
          if (storedEditId) editingProductId = storedEditId;
        }

        const saved = localStorage.getItem(STORAGE_KEY);
        if (saved) {
          try {
            const s = JSON.parse(saved);
            current = s.current || 0;
            maxStepReached = s.maxStepReached || 0;
            selectedQty = s.selectedQty || null;
            selectedColors = s.selectedColors || [];
            selectedLayers = s.selectedLayers || [];
            selectedPaper = s.selectedPaper || null;
            selectedShape = s.selectedShape || null;
            selectedDecorations = s.selectedDecorations || [];
            selectedRibbonJfyClearVariant = s.selectedRibbonJfyClearVariant || null;
            selectedRibbonJfySolidVariant = s.selectedRibbonJfySolidVariant || null;
            selectedMessageCardVariant = s.selectedMessageCardVariant || null;
            basePrice = s.basePrice || 0;
            productName = s.productName || '';
            productDesc = s.productDesc || '';
            productBadge = DELIVERY_BADGE_OPTIONS.includes(s.productBadge) ? s.productBadge : DELIVERY_BADGE_OPTIONS[0];
            productPrice = s.productPrice || '';
            productCoverImage = s.productCoverImage || '';
            productReadyToShip = Boolean(s.productReadyToShip);
            productStockQuantity = s.productStockQuantity || '';
            productArtificialFlowers = Boolean(s.productArtificialFlowers);
            selectedFlowerTones = s.selectedFlowerTones || [];
            selectedPaperTones = s.selectedPaperTones || [];
          } catch (err) { console.error('Failed to parse saved state', err); }
        } else {
          resetForm();
        }

        // Set productArtificialFlowers to true for artificial_flowers type if not explicitly set
        if (PRODUCT_TYPE === 'artificial_flowers' && !productArtificialFlowers) {
          productArtificialFlowers = true;
        }
        updateTotalPrice();
        updateStep1Summary();
        updateStep2Summary();
        updateStep3Summary();
        updateStep4Summary();
        updateUI();
      }

      function resetForm() {
        const isDirectType = PRODUCT_TYPE === 'velvet_flower' || PRODUCT_TYPE === 'artificial_flowers' || PRODUCT_TYPE === 'Money_Bouquet' || PRODUCT_TYPE === 'Design_flower' || PRODUCT_TYPE === 'design_flower';
        current = isDirectType ? 4 : 0;
        maxStepReached = isDirectType ? 4 : 0;
        selectedQty = null;
        selectedColors = [];
        selectedLayers = [];
        selectedPaper = null;
        selectedShape = null;
        selectedDecorations = [];
        selectedRibbonJfyClearVariant = null;
        selectedRibbonJfySolidVariant = null;
        selectedMessageCardVariant = null;
        basePrice = 0;
        productName = '';
        productDesc = '';
        productBadge = DELIVERY_BADGE_OPTIONS[0];
        productPrice = '';
        productCoverImage = '';
        productReadyToShip = false;
        productStockQuantity = '';
        productArtificialFlowers = PRODUCT_TYPE === 'artificial_flowers';
        selectedFlowerTones = [];
        selectedPaperTones = [];
        editingProductId = null;
        sessionStorage.removeItem(EDIT_ID_KEY);
        sessionStorage.removeItem(EDIT_KEY);
        sessionStorage.removeItem(EDIT_TYPE_KEY);
        localStorage.removeItem(STORAGE_KEY);
      }

      window.resetProductCreatorForm = function() {
        window.showBeautifulConfirm('คุณแน่ใจหรือไม่ว่าต้องการล้างข้อมูลเพื่อเริ่มระบุใหม่ทั้งหมด?', 'ยืนยันการล้างข้อมูล').then(ok => {
          if (ok) {
            resetForm();
            loadState();
          }
        });
      };

      const stepEls = document.querySelectorAll('.step');
      const stepNum = document.getElementById('step-num');
      const stepName = document.getElementById('step-name');
      const mainBox = document.getElementById('main-box');
      const btnPrev = document.getElementById('btn-prev-step');
      const stickyPrev = document.getElementById('sticky-prev-btn');
      const stickyNext = document.getElementById('sticky-next-btn');

      const orderItems = {};

      function getLayerExtraPrice() {
        const qty = selectedQty || 0;
        if (qty <= 3) return 0;
        if (qty <= 10) return 10;
        if (qty <= 20) return 15;
        return 20; 
      }

      function updateTotalPrice() {
        let total = calculateTotalPrice();
        const sv = document.getElementById('sticky-price-val');
        if (sv) sv.textContent = total.toLocaleString();
        const dv = document.getElementById('desktop-price-val');
        if (dv) dv.textContent = total.toLocaleString();
        
        const calcPriceEl = document.getElementById('calculated-price-display');
        if (calcPriceEl) calcPriceEl.textContent = total.toLocaleString();
      }

      function updateSummary() {
        const container = document.getElementById('summary-chips');
        if (!container) return;
        const keys = Object.keys(orderItems);
        if (keys.length === 0) {
          container.innerHTML = '<span class="summary-empty">ยังไม่ได้เลือกองค์ประกอบสินค้า...</span>';
          return;
        }
        container.innerHTML = keys.map(k => {
          const it = orderItems[k];
          return \`<span class="summary-chip">
            \${it.label}
          </span>\`;
        }).join('');
      }

      function renderStep1() {
        mainBox.style.justifyContent = 'flex-start';
        mainBox.innerHTML = \`
          <div class="qty-header">
            <h3>🌹 เลือกจำนวนดอกกุหลาบ</h3>
            <p>กรุณาเลือกจำนวนที่ต้องการ</p>
          </div>
          
          <div class="custom-dropdown" id="qty-dropdown">
            <div class="dropdown-header" onclick="toggleDropdown(event)">
              <span id="dropdown-label">\${selectedQty
            ? \`<span style="color:var(--deep-brown)"><b>\${selectedQty} ดอก</b> &nbsp;—&nbsp; \${basePrice.toLocaleString()} บาท</span>\`
            : 'ระบุจำนวนที่ท่านต้องการ'}</span>
              <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round"><path d="m6 9 6 6 6-6"/></svg>
            </div>
            <div class="dropdown-list">
              \${ROSE_PRICES.map(item => \`
                <div class="dropdown-item\${selectedQty === item.qty ? ' selected' : ''}"
                    data-qty="\${item.qty}"
                    onclick="selectQty(\${item.qty}, \${item.price})">
                  <span>\${item.qty} ดอก</span>
                  <span class="dropdown-price">\${item.price.toLocaleString()} ฿</span>
                </div>
              \`).join('')}
            </div>
          </div>

          <div style="width:100%; border-top:1px dashed var(--glass-border); margin: 32px 0 12px;"></div>

          <div class="qty-header">
            <h3>🎨 เลือกสีดอกกุหลาบ</h3>
            <p>สามารถเลือกได้มากกว่า 1 สี</p>
          </div>
          <div class="color-grid" id="color-grid">
            \${ROSE_COLORS.map(c => \`
              <div class="color-card\${selectedColors.includes(c.id) ? ' selected' : ''}" 
                  data-id="\${c.id}" 
                  onclick="selectColor('\${c.id}')">
                <div class="color-swatch" style="overflow:hidden; display:flex; align-items:center; justify-content:center;">
                  <img src="\${c.img}" alt="\${c.name}" style="width:100%; height:100%; object-fit:cover; border-radius:inherit;" />
                </div>
                <span class="color-name">\${c.name}</span>
              </div>
            \`).join('')}
          </div>
        \`;
      }

      function renderStep2() {
        mainBox.style.justifyContent = 'flex-start';
        const layerPrice = getLayerExtraPrice();
        const priceNote = layerPrice === 0
          ? 'เลือกฟรีทั้งหมด (ไม่มีค่าใช้จ่ายเพิ่ม)'
          : \`เลือกฟรี 1 อัน (ชิ้นถัดไป +\${layerPrice} บาท/อัน)\`;
        mainBox.innerHTML = \`
          <div class="qty-header">
            <h3>🌿 เลือกรองช่อ</h3>
            <p>\${priceNote}</p>
          </div>
          <div class="color-grid" id="layer-grid" style="margin-top:20px;">
            \${ROSE_LAYERS.map(c => \`
              <div class="color-card\${selectedLayers.includes(c.id) ? ' selected' : ''}" 
                  data-id="\${c.id}" 
                  onclick="selectLayer('\${c.id}')">
                <div class="color-swatch" style="overflow:hidden; display:flex; align-items:center; justify-content:center; background:var(--warm-white); border:1px solid var(--glass-border);">
                  \${c.img ? \`<img src="\${c.img}" alt="\${c.name}" style="width:100%; height:100%; object-fit:cover; border-radius:inherit;" />\` : ''}
                </div>
                <span class="color-name" style="text-transform:none; font-size:.8rem;">\${c.name}</span>
              </div>
            \`).join('')}
          </div>
        \`;
      }

      function renderStep3() {
        mainBox.style.justifyContent = 'flex-start';

        let availableShapes = ROSE_SHAPES;
        if (selectedQty < 10) {
          availableShapes = availableShapes.filter(c => c.id !== 'bouquet_triangle' && c.id !== 'bouquet_rectangle');
          if (selectedShape === 'bouquet_triangle' || selectedShape === 'bouquet_rectangle') {
            selectedShape = null;
            updateTotalPrice();
            saveState();
          }
        }

        mainBox.innerHTML = \`
          <div class="qty-header">
            <h3>📜 เลือกกระดาษห่อ</h3>
            <p>เลือกรูปแบบกระดาษห่อให้ช่อดอกไม้ของคุณ</p>
          </div>
          <div class="color-grid" id="paper-grid" style="margin-top:20px;">
            \${ROSE_PAPERS.map(c => \`
              <div class="color-card\${selectedPaper === c.id ? ' selected' : ''}" 
                  data-id="\${c.id}" 
                  onclick="selectPaper('\${c.id}')">
                <div class="color-swatch" style="overflow:hidden; display:flex; align-items:center; justify-content:center; background:var(--warm-white); border:1px solid var(--glass-border);">
                  \${c.img ? \`<img src="\${c.img}" alt="\${c.name}" style="width:100%; height:100%; object-fit:cover; border-radius:inherit;" />\` : ''}
                </div>
                <span class="color-name" style="text-transform:none; font-size:.8rem;">\${c.name}</span>
              </div>
            \`).join('')}
          </div>

          <div style="width:100%; border-top:1px dashed var(--glass-border); margin: 32px 0 12px;"></div>

          <div class="qty-header" id="shape-section">
            <h3>📦 เลือกรูปทรงห่อ</h3>
            <p>เลือกรูปทรงในการห่อช่อดอกไม้</p>
          </div>
          <div class="color-grid" id="shape-grid" style="margin-top:20px;">
            \${availableShapes.map(c => \`
              <div class="color-card\${selectedShape === c.id ? ' selected' : ''}" 
                  data-id="\${c.id}" 
                  onclick="selectShape('\${c.id}')">
                <div class="color-swatch" style="overflow:hidden; display:flex; align-items:center; justify-content:center; background:var(--warm-white); border:1px solid var(--glass-border);">
                  \${c.img ? \`<img src="\${c.img}" alt="\${c.name}" style="width:100%; height:100%; object-fit:cover; border-radius:inherit;" />\` : ''}
                </div>
                <span class="color-name" style="text-transform:none; font-size:.8rem; margin-bottom:4px;">\${c.name}</span>
                \${c.price > 0 ? \`<span style="font-size:.7rem; font-weight:700; color:var(--rose-gold); background:rgba(201,149,107,0.1); padding:2px 10px; border-radius:12px; letter-spacing:.02em;">+\${c.price} ฿</span>\` : ''}
              </div>
            \`).join('')}
          </div>
        \`;
      }

      function renderStep4() {
        mainBox.style.justifyContent = 'flex-start';
        const freeDecors = ROSE_DECORATIONS.filter(c => c.price === 0);
        const paidDecors = ROSE_DECORATIONS.filter(c => c.price > 0);

        mainBox.innerHTML = \`
          <div class="qty-header">
            <h3>✨ เลือกการตกแต่ง</h3>
            <p>เพิ่มความสวยงามให้ช่อดอกไม้ของคุณ (เลือกได้หลายแบบ หรือไม่รับก็ได้)</p>
          </div>

          <div style="margin-top:20px; text-align:left; width:100%;">
            <div style="font-size:.9rem; font-weight:600; color:var(--deep-brown); margin-bottom:12px; display:flex; align-items:center; gap:6px;">
              หอุปกรณ์ตกแต่งฟรี
            </div>
            <div class="color-grid" id="decor-free-grid">
              \${freeDecors.map(c => \`
                <div class="color-card\${selectedDecorations.includes(c.id) ? ' selected' : ''}"
                    data-id="\${c.id}"
                  onclick="\${c.id === 'ribbon_jfy_clear' ? \"selectDecoration('\" + c.id + \"'); toggleRibbonJfyClearDropdown()\" : c.id === 'ribbon_jfy_solid' ? \"selectDecoration('\" + c.id + \"'); toggleRibbonJfySolidDropdown()\" : c.id === 'message_card' ? \"selectDecoration('\" + c.id + \"'); toggleMessageCardDropdown()\" : \"selectDecoration('\" + c.id + \"')\"}">
                  <div class="color-swatch" style="overflow:hidden; display:flex; align-items:center; justify-content:center; background:var(--warm-white); border:1px solid var(--glass-border);">
                    \${c.img ? \`<img src="\${c.img}" alt="\${c.name}" style="width:100%; height:100%; object-fit:cover; border-radius:inherit;" />\` : ''}
                  </div>
                  <span class="color-name" style="text-transform:none; font-size:.8rem; margin-bottom:4px;">\${c.name}</span>
                  <span style="font-size:.7rem; font-weight:700; color:#4caf50; background:#e8f5e9; padding:2px 10px; border-radius:12px; letter-spacing:.02em;">ฟรี</span>
                </div>
              \`).join('')}
            </div>
          </div>

          <div style="width:100%; border-top:1px dashed var(--glass-border); margin: 30px 0 20px;"></div>

          <div style="text-align:left; width:100%;">
            <div style="font-size:.9rem; font-weight:600; color:var(--deep-brown); margin-bottom:12px; display:flex; align-items:center; gap:6px;">
               เพิ่มเติม (มีค่าบริการเพิ่ม)
            </div>
            <div class="color-grid" id="decor-paid-grid">
              \${paidDecors.map(c => \`
                <div class="color-card\${selectedDecorations.includes(c.id) ? ' selected' : ''}"
                    data-id="\${c.id}"
                  onclick="\${c.id === 'ribbon_jfy_clear' || c.id === 'ribbon_jfy_solid' || c.id === 'message_card' ? \"openDecorationVariant('\" + c.id + \"')\" : \"selectDecoration('\" + c.id + \"')\"}">
                  <div class="color-swatch" style="overflow:hidden; display:flex; align-items:center; justify-content:center; background:var(--warm-white); border:1px solid var(--glass-border);">
                    \${c.img ? \`<img src="\${c.img}" alt="\${c.name}" style="width:100%; height:100%; object-fit:cover; border-radius:inherit;" />\` : ''}
                  </div>
                  \${c.id === 'ribbon_jfy_clear' || c.id === 'ribbon_jfy_solid' || c.id === 'message_card' ? \`
                    <div class="ribbon-variant-dropdown\${openVariantDropdown === c.id ? ' open' : ''}" onclick="event.stopPropagation(); \${c.id === 'ribbon_jfy_clear' ? 'toggleRibbonJfyClearDropdown()' : c.id === 'ribbon_jfy_solid' ? 'toggleRibbonJfySolidDropdown()' : 'toggleMessageCardDropdown()'}">
                      <button type="button" class="color-name ribbon-variant-trigger" aria-expanded="\${selectedDecorations.includes(c.id)}">
                        <span>\${selectedDecorations.includes(c.id) ? (
                          c.id === 'ribbon_jfy_clear'
                            ? getRibbonJfyClearVariantLabel()
                            : c.id === 'ribbon_jfy_solid'
                            ? getRibbonJfySolidVariantLabel()
                            : getMessageCardVariantLabel()
                        ) : c.name}</span>
                        <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round">
                          <path d="m6 9 6 6 6-6" />
                        </svg>
                      </button>
                      <div class="ribbon-variant-menu">
                        \${(c.id === 'ribbon_jfy_clear' ? RIBBON_JFY_CLEAR_VARIANTS : c.id === 'ribbon_jfy_solid' ? RIBBON_JFY_SOLID_VARIANTS : MESSAGE_CARD_VARIANTS).map(option => \`
                          <button type="button" class="color-name ribbon-variant-option\${(
                            c.id === 'ribbon_jfy_clear'
                              ? selectedRibbonJfyClearVariant
                              : c.id === 'ribbon_jfy_solid'
                              ? selectedRibbonJfySolidVariant
                              : selectedMessageCardVariant
                          ) === option.id ? ' selected' : ''}" onclick="event.stopPropagation(); \${c.id === 'ribbon_jfy_clear' ? 'selectRibbonJfyClearVariant' : c.id === 'ribbon_jfy_solid' ? 'selectRibbonJfySolidVariant' : 'selectMessageCardVariant'}('\${option.id}')">
                            \${option.label}
                          </button>
                        \`).join('')}
                      </div>
                    </div>
                  \` : \`
                    <span class="color-name" style="text-transform:none; font-size:.8rem; margin-bottom:4px;">\${c.name}</span>
                  \`}
                  <span style="font-size:.7rem; font-weight:700; color:var(--rose-gold); background:rgba(201,149,107,0.1); padding:2px 10px; border-radius:12px; letter-spacing:.02em;">+\${c.price} ฿</span>
                </div>
              \`).join('')}
            </div>
          </div>
        \`;
      }

      function updateStep1Summary() {
        if (!selectedQty && selectedColors.length === 0) {
          delete orderItems[0];
        } else {
          let label = '';
          if (selectedQty) label += \`\${selectedQty} ดอก\`;
          if (selectedColors && selectedColors.length > 0) {
            const names = selectedColors.map(id => ROSE_COLORS.find(c => c.id === id)?.name).filter(Boolean).join(', ');
            if (label && names) label += ' · ';
            if (names) label += names;
          }
          orderItems[0] = { icon: '🌹', label: label, price: basePrice || 0 };
        }
        updateSummary();
      }

      function toggleDropdown(e) {
        if (e) e.stopPropagation();
        const dd = document.getElementById('qty-dropdown');
        if (dd) dd.classList.toggle('open');
      }

      window.selectQty = function(qty, price) {
        selectedQty = qty;
        basePrice = price;
        updateTotalPrice();
        updateStep1Summary();

        const lbl = document.getElementById('dropdown-label');
        if (lbl) lbl.innerHTML = \`<span style="color:var(--deep-brown)"><b>\${qty} ดอก</b> &nbsp;—&nbsp; \${price.toLocaleString()} บาท</span>\`;

        const dd = document.getElementById('qty-dropdown');
        if (dd) dd.classList.remove('open');

        document.querySelectorAll('.dropdown-item').forEach(item => {
          const itemQty = parseInt(item.dataset.qty);
          item.classList.toggle('selected', itemQty === qty);
        });
        saveState();
      }

      window.selectColor = function(id) {
        if (selectedColors.includes(id)) {
          selectedColors = selectedColors.filter(c => c !== id);
        } else {
          selectedColors.push(id);
        }
        updateStep1Summary();
        document.querySelectorAll('.color-card').forEach(card => {
          const isSelected = selectedColors.includes(card.dataset.id);
          card.classList.toggle('selected', isSelected);
        });
        saveState();
      }

      function updateStep2Summary() {
        if (selectedLayers.length === 0) {
          delete orderItems[1];
        } else {
          const names = selectedLayers.map(id => ROSE_LAYERS.find(c => c.id === id).name).join(', ');
          let label = names;
          let extra = 0;
          const layerUnitPrice = getLayerExtraPrice();
          if (selectedLayers.length > 1 && layerUnitPrice > 0) {
            extra = (selectedLayers.length - 1) * layerUnitPrice;
            label += \` (+\${extra} ฿)\`;
          }
          orderItems[1] = { icon: '🌿', label: label, price: extra };
        }
        updateSummary();
      }

      window.selectLayer = function(id) {
        if (selectedLayers.includes(id)) {
          selectedLayers = selectedLayers.filter(x => x !== id);
        } else {
          selectedLayers.push(id);
        }
        updateTotalPrice();
        updateStep2Summary();
        document.querySelectorAll('#layer-grid .color-card').forEach(card => {
          const isSelected = selectedLayers.includes(card.dataset.id);
          card.classList.toggle('selected', isSelected);
        });
        saveState();
      }

      function updateStep3Summary() {
        if (!selectedPaper && !selectedShape) {
          delete orderItems[2];
        } else {
          let label = '';
          if (selectedPaper) {
            const pName = ROSE_PAPERS.find(c => c.id === selectedPaper)?.name || '';
            label += pName ? (pName.startsWith('กระดาษ') ? pName : 'กระดาษ' + pName) : '';
          }
          if (selectedShape) {
            const sName = ROSE_SHAPES.find(c => c.id === selectedShape).name;
            label += (label ? ' · ' : '') + 'ทรง' + sName;
          }
          orderItems[2] = { icon: '📜', label: label, price: 0 };
        }
        updateSummary();
      }

      window.selectPaper = function(id) {
        selectedPaper = id;
        updateStep3Summary();
        document.querySelectorAll('#paper-grid .color-card').forEach(card => {
          const isSelected = card.dataset.id === id;
          card.classList.toggle('selected', isSelected);
        });
        saveState();
        setTimeout(() => {
          const shapeSection = document.getElementById('shape-section');
          if (shapeSection) shapeSection.scrollIntoView({ behavior: 'smooth', block: 'start' });
        }, 250);
      }

      window.selectShape = function(id) {
        selectedShape = id;
        updateStep3Summary();
        document.querySelectorAll('#shape-grid .color-card').forEach(card => {
          const isSelected = card.dataset.id === id;
          card.classList.toggle('selected', isSelected);
        });
        saveState();
      }

      function updateStep4Summary() {
        if (selectedDecorations.length === 0) {
          delete orderItems[3];
        } else {
          const names = selectedDecorations.map(id => {
            const item = ROSE_DECORATIONS.find(c => c.id === id);
            if (id === 'ribbon_jfy_clear') {
              const v = RIBBON_JFY_CLEAR_VARIANTS.find(x => x.id === selectedRibbonJfyClearVariant);
              return v ? v.label : (item?.name || id);
            }
            if (id === 'ribbon_jfy_solid') {
              const v = RIBBON_JFY_SOLID_VARIANTS.find(x => x.id === selectedRibbonJfySolidVariant);
              return v ? v.label : (item?.name || id);
            }
            if (id === 'message_card') {
              const v = MESSAGE_CARD_VARIANTS.find(x => x.id === selectedMessageCardVariant);
              return v ? ((item?.name || id) + ' (' + v.label + ')') : (item?.name || id);
            }
            return item?.name || id;
          }).join(', ');
          let totalExtra = selectedDecorations.reduce((acc, id) => {
            const item = ROSE_DECORATIONS.find(c => c.id === id);
            return acc + (item ? item.price : 0);
          }, 0);

          let label = names;
          if (totalExtra > 0) label += \` (+\${totalExtra} ฿)\`;

          orderItems[3] = { icon: '✨', label: label, price: totalExtra };
        }
        updateSummary();
      }

      window.selectDecoration = function(id) {
        if (selectedDecorations.includes(id)) {
          selectedDecorations = selectedDecorations.filter(x => x !== id);
          if (id === 'message_card') {
            selectedMessageCardVariant = null;
          }
          if (id === 'ribbon_jfy_clear') {
            selectedRibbonJfyClearVariant = null;
          }
          if (id === 'ribbon_jfy_solid') {
            selectedRibbonJfySolidVariant = null;
          }
        } else {
          selectedDecorations.push(id);
          if (id === 'message_card' && !selectedMessageCardVariant) {
            selectedMessageCardVariant = MESSAGE_CARD_VARIANTS[0].id;
          }
          if (id === 'ribbon_jfy_clear' && !selectedRibbonJfyClearVariant) {
            selectedRibbonJfyClearVariant = RIBBON_JFY_CLEAR_VARIANTS[0].id;
          }
          if (id === 'ribbon_jfy_solid' && !selectedRibbonJfySolidVariant) {
            selectedRibbonJfySolidVariant = RIBBON_JFY_SOLID_VARIANTS[0].id;
          }
        }
        updateTotalPrice();
        updateStep4Summary();
        document.querySelectorAll('#decor-free-grid .color-card, #decor-paid-grid .color-card').forEach(card => {
          const isSelected = selectedDecorations.includes(card.dataset.id);
          card.classList.toggle('selected', isSelected);
        });
        saveState();
      }

      window.openDecorationVariant = function(id) {
        const wasSelected = selectedDecorations.includes(id);
        selectDecoration(id);
        openVariantDropdown = wasSelected ? null : id;
        renderStep4();
      }

      window.toggleRibbonJfyClearDropdown = function() {
        if (!selectedDecorations.includes('ribbon_jfy_clear')) {
          selectedDecorations.push('ribbon_jfy_clear');
          selectedRibbonJfyClearVariant = selectedRibbonJfyClearVariant || RIBBON_JFY_CLEAR_VARIANTS[0].id;
        }
        openVariantDropdown = openVariantDropdown === 'ribbon_jfy_clear' ? null : 'ribbon_jfy_clear';
        renderStep4();
        saveState();
      }

      window.toggleRibbonJfySolidDropdown = function() {
        if (!selectedDecorations.includes('ribbon_jfy_solid')) {
          selectedDecorations.push('ribbon_jfy_solid');
          selectedRibbonJfySolidVariant = selectedRibbonJfySolidVariant || RIBBON_JFY_SOLID_VARIANTS[0].id;
        }
        openVariantDropdown = openVariantDropdown === 'ribbon_jfy_solid' ? null : 'ribbon_jfy_solid';
        renderStep4();
        saveState();
      }

      window.selectRibbonJfyClearVariant = function(variantId) {
        selectedRibbonJfyClearVariant = variantId;
        if (!selectedDecorations.includes('ribbon_jfy_clear')) {
          selectedDecorations.push('ribbon_jfy_clear');
        }
        openVariantDropdown = null;
        renderStep4();
        saveState();
      }

      window.selectRibbonJfySolidVariant = function(variantId) {
        selectedRibbonJfySolidVariant = variantId;
        if (!selectedDecorations.includes('ribbon_jfy_solid')) {
          selectedDecorations.push('ribbon_jfy_solid');
        }
        openVariantDropdown = null;
        renderStep4();
        saveState();
      }

      window.getRibbonJfyClearVariantLabel = function() {
        const variant = RIBBON_JFY_CLEAR_VARIANTS.find(v => v.id === selectedRibbonJfyClearVariant);
        return variant ? variant.label : 'เลือกสีโบว์โปร่ง';
      }

      window.getRibbonJfySolidVariantLabel = function() {
        const variant = RIBBON_JFY_SOLID_VARIANTS.find(v => v.id === selectedRibbonJfySolidVariant);
        return variant ? variant.label : 'เลือกสีโบว์ทึบ';
      }

      window.toggleMessageCardDropdown = function() {
        if (!selectedDecorations.includes('message_card')) {
          selectedDecorations.push('message_card');
          selectedMessageCardVariant = selectedMessageCardVariant || MESSAGE_CARD_VARIANTS[0].id;
        }
        openVariantDropdown = openVariantDropdown === 'message_card' ? null : 'message_card';
        renderStep4();
        saveState();
      }

      window.selectMessageCardVariant = function(variantId) {
        selectedMessageCardVariant = variantId;
        if (!selectedDecorations.includes('message_card')) {
          selectedDecorations.push('message_card');
        }
        openVariantDropdown = null;
        renderStep4();
        saveState();
      }

      window.getMessageCardVariantLabel = function() {
        const variant = MESSAGE_CARD_VARIANTS.find(v => v.id === selectedMessageCardVariant);
        return variant ? variant.label : 'เลือกแบบการ์ดข้อความ';
      }

      window.updateProductFormState = function() {
        const nameEl = document.getElementById('ipt-prod-name');
        if (nameEl) productName = nameEl.value;

        const descEl = document.getElementById('ipt-prod-desc');
        if (descEl) productDesc = descEl.value;

        const badgeEl = document.getElementById('ipt-prod-badge');
        if (badgeEl) productBadge = badgeEl.value;

        const priceEl = document.getElementById('ipt-prod-price');
        if (priceEl) productPrice = priceEl.value;

        const readyEl = document.getElementById('ipt-ready-to-ship');
        if (readyEl) productReadyToShip = readyEl.checked;

        const stockEl = document.getElementById('ipt-stock-quantity');
        if (stockEl) {
          productStockQuantity = stockEl.value;
          stockEl.disabled = !productReadyToShip;
          stockEl.style.opacity = productReadyToShip ? '1' : '0.55';
        }

        const stockWrap = document.getElementById('ready-stock-wrap');
        if (stockWrap) {
          stockWrap.style.display = productReadyToShip ? 'block' : 'none';
        }

        if (productReadyToShip) {
          productBadge = getReadyToShipBadge();
        } else if (!DELIVERY_BADGE_OPTIONS.includes(productBadge)) {
          productBadge = DELIVERY_BADGE_OPTIONS[0];
        }

        syncBadgeControl();

        saveState();
      };

      function validateReadyToShipStock() {
        if (!productReadyToShip) return true;
        const stock = parseInt(productStockQuantity, 10);
        if (!Number.isFinite(stock) || stock < 1) {
          showToast('กรุณาระบุจำนวนสินค้าพร้อมส่งอย่างน้อย 1 ชิ้น');
          const stockEl = document.getElementById('ipt-stock-quantity');
          if (stockEl) {
            stockEl.style.borderColor = '#e53935';
            setTimeout(() => { stockEl.style.borderColor = 'var(--glass-border)'; }, 2000);
          }
          return false;
        }
        productStockQuantity = String(stock);
        return true;
      }

      window.useCalculatedPrice = function() {
        const total = calculateTotalPrice();
        productPrice = String(total);
        const priceEl = document.getElementById('ipt-prod-price');
        if (priceEl) priceEl.value = productPrice;
        saveState();
      };

      window.handleCoverImageUpload = function(event) {
        const file = event.target.files[0];
        if (!file) return;

        const reader = new FileReader();

        reader.onload = function(e) {
          if (typeof e.target?.result !== 'string') {
            window.showBeautifulAlert('ไฟล์รูปภาพไม่ถูกต้องค่ะ', 'error', 'อัปโหลดไม่สำเร็จ');
            return;
          }

          productCoverImage = e.target.result;
          saveState();
          renderStep5();
        };

        reader.readAsDataURL(file);
      };

      window.removeUploadedImage = function() {
        productCoverImage = '';
        saveState();
        renderStep5();
      };

      window.toggleFlowerTone = function(tone) {
        const index = selectedFlowerTones.indexOf(tone);
        if (index > -1) {
          selectedFlowerTones.splice(index, 1);
        } else {
          selectedFlowerTones.push(tone);
        }
        
        const button = document.querySelector(\`#flower-color-tones button[data-tone="\${tone}"]\`);
        if (button) {
          button.classList.toggle('tone-selected', selectedFlowerTones.includes(tone));
        }
        
        saveState();
      };

      window.togglePaperTone = function(tone) {
        const index = selectedPaperTones.indexOf(tone);
        if (index > -1) {
          selectedPaperTones.splice(index, 1);
        } else {
          selectedPaperTones.push(tone);
        }
        
        const button = document.querySelector(\`#paper-color-tones button[data-tone="\${tone}"]\`);
        if (button) {
          button.classList.toggle('tone-selected', selectedPaperTones.includes(tone));
        }
        
        saveState();
      };

      function renderStep5() {
        mainBox.style.justifyContent = 'flex-start';
        mainBox.innerHTML = \`
          <div class="qty-header">
            <h3>ข้อมูลและการแสดงผลสินค้า</h3>
            <p>กรอกข้อมูลรายละเอียดของสินค้าที่จะนำไปแสดงบนหน้าแรก Our Products</p>
          </div>
          
          <div style="width:100%; margin-top:20px; text-align: left;">
            <div class="form-group">
              <label style="font-weight: 600; color: var(--deep-brown); margin-bottom: 6px; display: block;">ชื่อสินค้า</label>
              <input type="text" id="ipt-prod-name" placeholder="เช่น ช่อกุหลาบรักนิรันดร์ชมพูประกาย" value="\${productName}" oninput="updateProductFormState()" style="width: 100%; background: var(--glass-bg); border: 1px solid var(--glass-border); padding: 12px; border-radius: 12px; color: var(--text-color); font-size: 16px;">
            </div>
            
            <div class="form-group" style="margin-top: 15px;">
              <label style="font-weight: 600; color: var(--deep-brown); margin-bottom: 6px; display: block;">คำอธิบาย / รายละเอียดสินค้า</label>
              <textarea id="ipt-prod-desc" placeholder="เช่น ดอกกุหลาบประกายวิบวับ จัดในกล่องพรีเมียม สวยสะดุดตา..." oninput="updateProductFormState()" style="width: 100%; min-height: 80px; background: var(--glass-bg); border: 1px solid var(--glass-border); padding: 12px; border-radius: 12px; color: var(--text-color); font-size: 16px; font-family: inherit;">\${productDesc}</textarea>
            </div>
            
            <div class="form-group" style="margin-top: 20px;">
              <label style="font-weight: 600; color: var(--deep-brown); margin-bottom: 8px; display: block;">โทนสีดอกไม้</label>
              <p style="margin: 0 0 10px; color: var(--mid-brown); font-size: 0.82rem;">เลือกโทนสีดอกไม้เพื่อให้ลูกค้าค้นหาสินค้าได้ง่ายขึ้น (เลือกได้หลายสี)</p>
              <div style="display: flex; flex-wrap: wrap; gap: 12px;" id="flower-color-tones">
                <button type="button" data-tone="ขาว" class="tone-swatch \${selectedFlowerTones.includes('ขาว') ? 'tone-selected' : ''}" onclick="toggleFlowerTone('ขาว')" style="width: 36px; height: 36px; border-radius: 50%; border: 2px solid #e0e0e0; cursor: pointer; transition: all 0.2s; padding: 0; background: #FFFFFF;"></button>
                <button type="button" data-tone="ชมพู" class="tone-swatch \${selectedFlowerTones.includes('ชมพู') ? 'tone-selected' : ''}" onclick="toggleFlowerTone('ชมพู')" style="width: 36px; height: 36px; border-radius: 50%; border: 2px solid transparent; cursor: pointer; transition: all 0.2s; padding: 0; background: #FFB6C1;"></button>
                <button type="button" data-tone="แดง" class="tone-swatch \${selectedFlowerTones.includes('แดง') ? 'tone-selected' : ''}" onclick="toggleFlowerTone('แดง')" style="width: 36px; height: 36px; border-radius: 50%; border: 2px solid transparent; cursor: pointer; transition: all 0.2s; padding: 0; background: #DC143C;"></button>
                <button type="button" data-tone="ฟ้า" class="tone-swatch \${selectedFlowerTones.includes('ฟ้า') ? 'tone-selected' : ''}" onclick="toggleFlowerTone('ฟ้า')" style="width: 36px; height: 36px; border-radius: 50%; border: 2px solid transparent; cursor: pointer; transition: all 0.2s; padding: 0; background: #87CEEB;"></button>
                <button type="button" data-tone="ม่วง" class="tone-swatch \${selectedFlowerTones.includes('ม่วง') ? 'tone-selected' : ''}" onclick="toggleFlowerTone('ม่วง')" style="width: 36px; height: 36px; border-radius: 50%; border: 2px solid transparent; cursor: pointer; transition: all 0.2s; padding: 0; background: #9370DB;"></button>
                <button type="button" data-tone="ส้ม" class="tone-swatch \${selectedFlowerTones.includes('ส้ม') ? 'tone-selected' : ''}" onclick="toggleFlowerTone('ส้ม')" style="width: 36px; height: 36px; border-radius: 50%; border: 2px solid transparent; cursor: pointer; transition: all 0.2s; padding: 0; background: #FF8C00;"></button>
                <button type="button" data-tone="เหลือง" class="tone-swatch \${selectedFlowerTones.includes('เหลือง') ? 'tone-selected' : ''}" onclick="toggleFlowerTone('เหลือง')" style="width: 36px; height: 36px; border-radius: 50%; border: 2px solid transparent; cursor: pointer; transition: all 0.2s; padding: 0; background: #FFD700;"></button>
                <button type="button" data-tone="เขียว" class="tone-swatch \${selectedFlowerTones.includes('เขียว') ? 'tone-selected' : ''}" onclick="toggleFlowerTone('เขียว')" style="width: 36px; height: 36px; border-radius: 50%; border: 2px solid transparent; cursor: pointer; transition: all 0.2s; padding: 0; background: #32CD32;"></button>
                <button type="button" data-tone="ครีม" class="tone-swatch \${selectedFlowerTones.includes('ครีม') ? 'tone-selected' : ''}" onclick="toggleFlowerTone('ครีม')" style="width: 36px; height: 36px; border-radius: 50%; border: 2px solid #e6dec3; cursor: pointer; transition: all 0.2s; padding: 0; background: #FFFDD0;"></button>
              </div>
            </div>
            
            <div class="form-group" style="margin-top: 20px;">
              <label style="font-weight: 600; color: var(--deep-brown); margin-bottom: 8px; display: block;">โทนสีกระดาษ</label>
              <p style="margin: 0 0 10px; color: var(--mid-brown); font-size: 0.82rem;">เลือกโทนสีกระดาษห่อเพื่อให้ลูกค้าค้นหาสินค้าได้ง่ายขึ้น (เลือกได้หลายสี)</p>
              <div style="display: flex; flex-wrap: wrap; gap: 12px;" id="paper-color-tones">
                <button type="button" data-tone="ขาว" class="tone-swatch \${selectedPaperTones.includes('ขาว') ? 'tone-selected' : ''}" onclick="togglePaperTone('ขาว')" style="width: 36px; height: 36px; border-radius: 50%; border: 2px solid #e0e0e0; cursor: pointer; transition: all 0.2s; padding: 0; background: #FFFFFF;"></button>
                <button type="button" data-tone="ดำ" class="tone-swatch \${selectedPaperTones.includes('ดำ') ? 'tone-selected' : ''}" onclick="togglePaperTone('ดำ')" style="width: 36px; height: 36px; border-radius: 50%; border: 2px solid transparent; cursor: pointer; transition: all 0.2s; padding: 0; background: #000000;"></button>
                <button type="button" data-tone="น้ำตาล" class="tone-swatch \${selectedPaperTones.includes('น้ำตาล') ? 'tone-selected' : ''}" onclick="togglePaperTone('น้ำตาล')" style="width: 36px; height: 36px; border-radius: 50%; border: 2px solid transparent; cursor: pointer; transition: all 0.2s; padding: 0; background: #8B4513;"></button>
                <button type="button" data-tone="ชมพู" class="tone-swatch \${selectedPaperTones.includes('ชมพู') ? 'tone-selected' : ''}" onclick="togglePaperTone('ชมพู')" style="width: 36px; height: 36px; border-radius: 50%; border: 2px solid transparent; cursor: pointer; transition: all 0.2s; padding: 0; background: #FFB6C1;"></button>
                <button type="button" data-tone="น้ำเงิน" class="tone-swatch \${selectedPaperTones.includes('น้ำเงิน') ? 'tone-selected' : ''}" onclick="togglePaperTone('น้ำเงิน')" style="width: 36px; height: 36px; border-radius: 50%; border: 2px solid transparent; cursor: pointer; transition: all 0.2s; padding: 0; background: #4169E1;"></button>
                <button type="button" data-tone="เขียว" class="tone-swatch \${selectedPaperTones.includes('เขียว') ? 'tone-selected' : ''}" onclick="togglePaperTone('เขียว')" style="width: 36px; height: 36px; border-radius: 50%; border: 2px solid transparent; cursor: pointer; transition: all 0.2s; padding: 0; background: #32CD32;"></button>
              </div>
            </div>
            
            <div class="form-group" style="margin-top: 15px;">
              <label style="font-weight: 600; color: var(--deep-brown); margin-bottom: 6px; display: block;">ป้ายกำกับสินค้า (Badge)</label>
              <input type="hidden" id="ipt-prod-badge" value="\${getResolvedProductBadge()}">
              <div style="border: 1px solid rgba(219,138,158,0.22); background: linear-gradient(180deg, rgba(255,255,255,0.86), rgba(255,250,251,0.78)); border-radius: 18px; padding: 14px; box-shadow: 0 8px 24px rgba(80,50,57,0.05);">
                <div style="display: grid; grid-template-columns: repeat(3, minmax(0, 1fr)); gap: 10px;">
                  \${DELIVERY_BADGE_OPTIONS.map((option, index) => \`
                    <button type="button" data-delivery-badge="\${option}" onclick="selectDeliveryBadge('\${option}')" class="badge-choice \${!productReadyToShip && getResolvedProductBadge() === option ? 'selected' : ''}" style="border: 1px solid \${!productReadyToShip && getResolvedProductBadge() === option ? 'var(--rose-gold)' : 'var(--glass-border)'}; background: \${!productReadyToShip && getResolvedProductBadge() === option ? 'rgba(219,138,158,0.13)' : '#fff'}; color: var(--deep-brown); border-radius: 12px; padding: 10px 8px; min-height: 52px; font-size: 0.82rem; font-weight: 700; cursor: \${productReadyToShip ? 'default' : 'pointer'}; box-shadow: \${!productReadyToShip && getResolvedProductBadge() === option ? '0 8px 18px rgba(219,138,158,0.14)' : 'none'}; transition: all 0.18s ease;">
                      \${option}
                    </button>
                  \`).join('')}
                </div>
              </div>
            </div>

            <div class="form-group" style="margin-top: 10px; padding: 14px; border: 1px solid rgba(219,138,158,0.2); border-radius: 16px; background: rgba(255,255,255,0.72);">
              <label for="ipt-ready-to-ship" style="display: flex; align-items: center; gap: 10px; font-weight: 700; color: var(--deep-brown); cursor: pointer;">
                <input type="checkbox" id="ipt-ready-to-ship" \${productReadyToShip ? 'checked' : ''} onchange="updateProductFormState()" style="width: 18px; height: 18px; accent-color: var(--rose-gold);">
                <span style="display: flex; flex-direction: column; gap: 4px;">
                  <span>สินค้าพร้อมส่ง</span>
                  <span id="ready-badge-preview" style="display: inline-flex; width: fit-content; color: #fff; background: var(--rose-gold); border-radius: 999px; padding: 4px 10px; font-size: 0.75rem; font-weight: 700;">\${getResolvedProductBadge()}</span>
                </span>
              </label>
              <p style="margin: 8px 0 0; color: var(--mid-brown); font-size: 0.82rem; line-height: 1.5;">ระบบจะใช้ป้ายพร้อมส่งแทนตัวเลือกด้านบน</p>
              <div id="ready-stock-wrap" style="display: \${productReadyToShip ? 'block' : 'none'}; margin-top: 12px;">
                <label style="font-weight: 600; color: var(--deep-brown); margin-bottom: 6px; display: block;">จำนวนพร้อมส่ง</label>
                <input type="number" id="ipt-stock-quantity" min="1" step="1" placeholder="เช่น 3" value="\${productStockQuantity}" oninput="updateProductFormState()" \${productReadyToShip ? '' : 'disabled'} style="width: 100%; background: #fff; border: 1px solid var(--glass-border); padding: 11px 12px; border-radius: 12px; color: var(--text-color); font-size: 16px; opacity: \${productReadyToShip ? '1' : '0.55'}; box-shadow: inset 0 1px 0 rgba(255,255,255,0.8);">
              </div>
            </div>

            <div class="form-group" style="margin-top: 15px;">
              <label style="font-weight: 600; color: var(--deep-brown); margin-bottom: 6px; display: block;">ราคาสินค้า (บาท)</label>
              <input type="number" id="ipt-prod-price" placeholder="ระบุราคา เช่น 1290" value="\${productPrice}" oninput="updateProductFormState()" style="width: 100%; background: var(--glass-bg); border: 1px solid var(--glass-border); padding: 12px; border-radius: 12px; color: var(--text-color); font-size: 16px;">
              <div style="margin-top: 8px; font-size: 0.8rem; color: var(--mid-brown); display: flex; align-items: center; justify-content: space-between;">
                <span>* ราคาประเมินตามจริงจากช่อที่เลือก: <strong style="color: var(--rose-gold)">\${calculateTotalPrice().toLocaleString()}</strong> บาท</span>
                <button type="button" onclick="useCalculatedPrice()" style="background: var(--soft-peach); border: 1px solid var(--glass-border); color: var(--deep-brown); padding: 3px 8px; border-radius: 8px; cursor: pointer; font-size: 0.75rem; font-weight: 600; transition: all 0.2s;">ใช้ราคานี้</button>
              </div>
            </div>

            <div class="form-group" style="margin-top: 20px;">
              <label style="font-weight: 600; color: var(--deep-brown); margin-bottom: 6px; display: block;">รูปภาพหน้าปกสินค้า</label>
              <div class="cover-image-uploader-container">
                <input type="file" id="ipt-prod-image" accept="image/*" onchange="handleCoverImageUpload(event)" style="display: none;">
                <div class="uploader-box" onclick="document.getElementById('ipt-prod-image').click()" style="border: 2px dashed var(--rose-gold); background: rgba(219, 138, 158, 0.03); border-radius: 16px; padding: 25px; text-align: center; cursor: pointer; transition: all 0.2s;">
                  \${productCoverImage ? \`
                    <div style="position: relative; display: inline-block; max-width: 100%;">
                      <img src="\${productCoverImage}" alt="Preview" style="display: block; max-width: 100%; max-height: 200px; object-fit: contain; background: #fff; border-radius: 10px;">
                      <button type="button" onclick="event.stopPropagation(); removeUploadedImage()" class="remove-preview-btn" style="position: absolute; top: 8px; right: 8px; width: 30px; height: 30px; border-radius: 50%; border: none; background: rgba(0,0,0,0.6); color: #fff; display: flex; align-items: center; justify-content: center; cursor: pointer; font-weight: bold; font-size: 0.8rem; transition: background 0.2s;">✕</button>
                    </div>
                  \` : \`
                    <span class="upload-icon" style="font-size: 1.8rem; display: block; margin-bottom: 6px;">📷</span>
                    <span class="upload-text" style="font-size: 0.85rem; color: var(--mid-brown); font-weight: 600;">คลิกเพื่อเลือกไฟล์รูปภาพหน้าปก</span>
                  \`}
                </div>
              </div>
            </div>
          </div>
        \`;
      }

      function updateUI() {
        const isDirectType = PRODUCT_TYPE === 'velvet_flower' || PRODUCT_TYPE === 'artificial_flowers' || PRODUCT_TYPE === 'Money_Bouquet' || PRODUCT_TYPE === 'Design_flower' || PRODUCT_TYPE === 'design_flower';
        stepEls.forEach((el, i) => {
          el.classList.remove('active', 'done');
          if (isDirectType) {
            if (i < 4) el.style.display = 'none';
            else el.style.display = '';
          }
          if (i < current || (i < maxStepReached && i !== current)) el.classList.add('done');
          if (i === current) el.classList.add('active');
        });
        const s = steps[current];
        if (stepNum) stepNum.textContent = current + 1;
        if (stepName) stepName.textContent = s.name;

        if (current === 0) renderStep1();
        else if (current === 1) renderStep2();
        else if (current === 2) renderStep3();
        else if (current === 3) renderStep4();
        else if (current === 4) renderStep5();

        const isLast = current === steps.length - 1;
        const isFirst = isDirectType ? true : current === 0;
        const actionLabel = isLast
          ? (editingProductId ? 'บันทึก' : 'สร้างสินค้า')
          : 'ถัดไป';

        if (btnPrev) btnPrev.style.visibility = isFirst ? 'hidden' : 'visible';
        const nextBtnEl = document.getElementById('btn-next-step');
        if (nextBtnEl) {
          nextBtnEl.innerHTML = actionLabel;
        }
        if (stickyPrev) stickyPrev.style.visibility = isFirst ? 'hidden' : 'visible';
        if (stickyNext) {
          stickyNext.innerHTML = actionLabel;
        }
      }

      window.nextStep = function() {
        const isDirectType = PRODUCT_TYPE === 'velvet_flower' || PRODUCT_TYPE === 'artificial_flowers' || PRODUCT_TYPE === 'Money_Bouquet' || PRODUCT_TYPE === 'Design_flower' || PRODUCT_TYPE === 'design_flower';
        if (isDirectType) {
          if (current === 4) {
            if (!productName.trim() || !productPrice.trim() || !productCoverImage) {
              showToast('กรุณากรอกข้อมูลที่จำเป็นให้ครบถ้วน (ชื่อสินค้า, ราคาสินค้า และรูปหน้าปก)');
              const ids = ['ipt-prod-name', 'ipt-prod-price'];
              ids.forEach(id => {
                const el = document.getElementById(id);
                if (el && !el.value.trim()) {
                  el.style.borderColor = '#e53935';
                  setTimeout(() => { el.style.borderColor = 'var(--glass-border)'; }, 2000);
                }
            });
            return;
          }
          if (!validateReadyToShipStock()) {
            return;
          }
          submitProductToFirestore();
        }
          return;
        }
        if (current === 0) {
          if (selectedQty === null || selectedColors.length === 0) {
            const gridId = selectedQty === null ? 'qty-dropdown' : 'color-grid';
            const element = document.getElementById(gridId);
            if (element) {
              element.style.animation = 'none';
              element.style.transition = 'transform .1s';
              setTimeout(() => { element.style.transform = 'translateX(8px)'; }, 0);
              setTimeout(() => { element.style.transform = 'translateX(-8px)'; }, 100);
              setTimeout(() => { element.style.transform = 'translateX(5px)'; }, 200);
              setTimeout(() => { element.style.transform = 'translateX(0)'; }, 300);
            }
            const msg = selectedQty === null ? 'กรุณาเลือกจำนวนดอกกุหลาบ' : 'กรุณาเลือกสีดอกกุหลาบอย่างน้อย 1 สี';
            showToast(msg);
            return;
          }
        } else if (current === 1) {
          if (selectedLayers.length === 0) {
            const grid = document.getElementById('layer-grid');
            if (grid) {
              grid.style.animation = 'none';
              grid.style.transition = 'transform .1s';
              setTimeout(() => { grid.style.transform = 'translateX(8px)'; }, 0);
              setTimeout(() => { grid.style.transform = 'translateX(-8px)'; }, 100);
              setTimeout(() => { grid.style.transform = 'translateX(5px)'; }, 200);
              setTimeout(() => { grid.style.transform = 'translateX(0)'; }, 300);
            }
            showToast('กรุณาเลือกรองช่ออย่างน้อย 1 แบบ');
            return;
          }
        } else if (current === 2) {
          if (!selectedPaper || !selectedShape) {
            const gridId = !selectedPaper ? 'paper-grid' : 'shape-grid';
            const element = document.getElementById(gridId);
            if (element) {
              element.style.animation = 'none';
              element.style.transition = 'transform .1s';
              setTimeout(() => { element.style.transform = 'translateX(8px)'; }, 0);
              setTimeout(() => { element.style.transform = 'translateX(-8px)'; }, 100);
              setTimeout(() => { element.style.transform = 'translateX(5px)'; }, 200);
              setTimeout(() => { element.style.transform = 'translateX(0)'; }, 300);
            }
            showToast(!selectedPaper ? 'กรุณาเลือกกระดาษห่อช่อดอกไม้' : 'กรุณาเลือกรูปทรงการห่อ');
            return;
          }
        } else if (current === 4) {
          if (!productName.trim() || !productPrice.trim() || !productCoverImage) {
            showToast('กรุณากรอกข้อมูลที่จำเป็นให้ครบถ้วน (ชื่อสินค้า, ราคาสินค้า และรูปหน้าปก)');
            const ids = ['ipt-prod-name', 'ipt-prod-price'];
            ids.forEach(id => {
              const el = document.getElementById(id);
              if (el && !el.value.trim()) {
                el.style.borderColor = '#e53935';
                setTimeout(() => { el.style.borderColor = 'var(--glass-border)'; }, 2000);
              }
            });
            return;
          }
          if (!validateReadyToShipStock()) {
            return;
          }
        }

        if (current < steps.length - 1) {
          current++;
          if (current > maxStepReached) maxStepReached = current;
          saveState();
          updateUI();
        } else {
          submitProductToFirestore();
        }
      }

      window.prevStep = function() {
        const isDirectType = PRODUCT_TYPE === 'velvet_flower' || PRODUCT_TYPE === 'artificial_flowers' || PRODUCT_TYPE === 'Money_Bouquet' || PRODUCT_TYPE === 'Design_flower' || PRODUCT_TYPE === 'design_flower';
        if (isDirectType) {
          return;
        }
        if (current > 0) {
          current--;
          saveState();
          updateUI();
        }
      }

      async function submitProductToFirestore() {
        try {
          const btn = document.getElementById('btn-next-step');
          const sbtn = document.getElementById('sticky-next-btn');
          if (btn) btn.disabled = true;
          if (sbtn) sbtn.disabled = true;
          
          showToast('กำลังนำเข้าข้อมูลสินค้าเข้าร้าน...');

          const isReference = PRODUCT_TYPE === 'Design_flower' || PRODUCT_TYPE === 'design_flower';
          let coverImage = productCoverImage;
          if (coverImage.startsWith('data:')) {
            const uploadResponse = await fetch('/api/upload-image', {
              method: 'POST',
              headers: { 'Content-Type': 'application/json' },
              body: JSON.stringify({
                base64File: coverImage,
                path: 'products/' + (editingProductId || crypto.randomUUID()) + '_' + Date.now()
              })
            });
            const uploadData = await uploadResponse.json();
            if (!uploadResponse.ok || !uploadData.url) {
              throw new Error(uploadData.error || 'Product image upload failed');
            }
            coverImage = uploadData.url;
          }

          const productData = {
            name: productName.trim(),
            description: productDesc.trim() || (
              isReference ? 'ช่อดอกไม้สั่งทำพิเศษตามแบบ Reference' :
              PRODUCT_TYPE === 'velvet_flower' ? 'ดอกไม้ลวดกำมะหยี่สั่งทำพิเศษตามแบบ' :
              PRODUCT_TYPE === 'artificial_flowers' ? 'ดอกไม้ประดิษฐ์สั่งทำพิเศษตามแบบ' :
              PRODUCT_TYPE === 'Money_Bouquet' ? 'ดอกไม้ธนบัตรสั่งทำพิเศษตามแบบ' :
              'ช่อกุหลาบกลิตเตอร์สั่งทำพิเศษตามแบบ'
            ),
            price: parseFloat(productPrice),
            badge: getResolvedProductBadge(),
            coverImage,
            type: PRODUCT_TYPE,
            category: isReference ? 'reference' : (PRODUCT_TYPE === 'velvet_flower' ? 'velvet' : PRODUCT_TYPE === 'artificial_flowers' ? 'artificial' : PRODUCT_TYPE === 'Money_Bouquet' ? 'money_bouquet' : 'glitter'),
            isReference: isReference,
            hideFromHome: isReference,
            readyToShip: productReadyToShip,
            stockQuantity: productReadyToShip ? parseInt(productStockQuantity, 10) : 0,
            soldOut: productReadyToShip ? parseInt(productStockQuantity, 10) <= 0 : false,
            Artificial_flowers: isReference ? false : productArtificialFlowers,
            flowerTones: selectedFlowerTones,
            paperTones: selectedPaperTones,
            config: {
              selectedQty,
              selectedColors,
              selectedLayers,
              selectedPaper,
              selectedShape,
              selectedDecorations,
              basePrice
            }
          };

          // dynamic Firestore call injected via window helper set in react context
          const isEditing = Boolean(editingProductId);
          const ok = isEditing
            ? await window.updateProductFirebaseHelper(editingProductId, productData)
            : await window.saveProductFirebaseHelper(productData);
          if (ok) {
            resetForm();
            const message = isEditing
              ? 'อัปเดตสินค้าและข้อมูลใน Our Products สำเร็จเรียบร้อยแล้วค่ะ!'
              : 'สร้างตัวสินค้าและนำขึ้นแสดงใน Our Products สำเร็จเรียบร้อยแล้วค่ะ!';
            const title = isEditing ? 'อัปเดตสำเร็จ' : 'สร้างสินค้าสำเร็จ';
            window.showBeautifulAlert(message, 'success', title).then(() => {
              window.location.href = '/admin/manage-products';
            });
          } else {
            throw new Error('Firebase save returned false');
          }

        } catch (err) {
          const errorMessage = err instanceof Error ? err.message : String(err);
          const isBillingDisabled = errorMessage.includes('billing account') || errorMessage.includes('accountDisabled');
          console.error('Failed to submit product:', errorMessage);
          window.showBeautifulAlert(
            isBillingDisabled
              ? 'Firebase Storage ถูกปิดใช้งานเนื่องจาก billing account ของโปรเจกต์ปิดอยู่ กรุณาเปิดใช้งาน billing แล้วลองใหม่ค่ะ'
              : 'เกิดข้อผิดพลาดในการสร้างสินค้า กรุณาลองใหม่อีกครั้งนะคะ',
            'error',
            isBillingDisabled ? 'ต้องเปิดใช้งาน Billing' : 'บันทึกไม่สำเร็จ'
          );
          const btn = document.getElementById('btn-next-step');
          const sbtn = document.getElementById('sticky-next-btn');
          if (btn) btn.disabled = false;
          if (sbtn) sbtn.disabled = false;
        }
      }

      function showToast(msg) {
        let t = document.getElementById('toast-msg');
        if (!t) {
          t = document.createElement('div');
          t.id = 'toast-msg';
          t.style.cssText = \`
            position:fixed; bottom:90px; left:50%; transform:translateX(-50%);
            background:var(--deep-brown); color:#fff;
            padding:10px 22px; border-radius:50px;
            font-size:.82rem; font-weight:500; letter-spacing:.04em;
            z-index:2000; white-space:nowrap;
            box-shadow:0 6px 20px rgba(0,0,0,.25);
            opacity:0; transition:opacity .3s;
          \`;
          document.body.appendChild(t);
        }
        t.textContent = msg;
        t.style.opacity = '1';
        clearTimeout(t._to);
        t._to = setTimeout(() => { t.style.opacity = '0'; }, 2200);
      }

      document.addEventListener('click', function (e) {
        const dd = document.getElementById('qty-dropdown');
        if (dd && dd.classList.contains('open') && !dd.contains(e.target)) {
          dd.classList.remove('open');
        }
      });

      // Stepper click controls
      stepEls.forEach((el, i) => {
        el.addEventListener('click', () => {
          if (i <= maxStepReached && i !== current) {
            current = i;
            saveState();
            updateUI();
          }
        });
      });

      loadState();
    `;

    document.body.appendChild(script);
    return () => {
      document.body.removeChild(script);
    };
  }, [isAdminUser, selectedType]);

  // Expose React Firebase wrapper helper to window for pure JS inside dangerouslySetInnerHTML script
  useEffect(() => {
    if (typeof window !== 'undefined') {
      (window as any).saveProductFirebaseHelper = async (productData: any) => {
        try {
          await addDoc(collection(db, 'products'), {
            ...productData,
            createdAt: serverTimestamp()
          });
          return true;
        } catch (e) {
          console.error("Firebase Wrapper Error:", e);
          return false;
        }
      };

      (window as any).updateProductFirebaseHelper = async (productId: string, productData: any) => {
        try {
          await updateDoc(doc(db, 'products', productId), {
            ...productData,
            updatedAt: serverTimestamp()
          });
          return true;
        } catch (e) {
          console.error("Firebase Update Error:", e);
          return false;
        }
      };
    }
  }, []);



  if (loading) {
    return (
      <div style={{ height: '100vh', display: 'flex', alignItems: 'center', justifyContent: 'center', background: '#fffafb' }}>
        <div style={{ color: '#db8a9e', fontSize: '1.2rem', fontFamily: 'serif', fontStyle: 'italic' }}>ระบบสร้างสินค้าหลังบ้าน...</div>
      </div>
    );
  }

  if (isAdminUser === false) {
    return (
      <div style={{ height: '100vh', display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', background: '#fffafb', fontFamily: 'sans-serif', textAlign: 'center', padding: '20px' }}>
        <div style={{ background: '#fff', padding: '40px', borderRadius: '24px', boxShadow: '0 10px 30px rgba(219, 138, 158, 0.1)', maxWidth: '400px' }}>
          <div style={{ fontSize: '3rem', marginBottom: '20px' }}>🔒</div>
          <h2 style={{ color: '#5c4738', marginBottom: '10px' }}>ไม่ได้รับอนุญาตให้เข้าถึง</h2>
          <p style={{ color: '#a08a8e', fontSize: '0.95rem', marginBottom: '25px' }}>ขออภัย หน้าเว็บส่วนนี้จำกัดการเข้าถึงเฉพาะผู้ดูแลระบบที่มีสิทธิ์เท่านั้น</p>
          <button style={{ background: '#db8a9e', color: '#fff', border: 'none', padding: '12px 24px', borderRadius: '12px', cursor: 'pointer', fontWeight: 600 }} onClick={() => router.push('/')}>
            กลับไปหน้าหลัก
          </button>
        </div>
      </div>
    );
  }

  const formatPrice = (value: any) => {
    const num = Number(value);
    if (!Number.isFinite(num)) return '-';
    return num.toLocaleString();
  };

  const getProductShareUrl = (product: any) => {
    if (typeof window === 'undefined') return '';
    const productType = detectProductStudioType(product);
    const routeByType: Record<ProductStudioType, string> = {
      glitter_rose: '/glitter_rose',
      velvet_flower: '/velvet_wire',
      artificial_flowers: '/artificial_flowers',
      Money_Bouquet: '/money_bouquet',
      Design_flower: '/artificial_flowers',
      design_flower: '/artificial_flowers',
    };
    const url = new URL(routeByType[productType] || '/artificial_flowers', window.location.origin);
    url.searchParams.set('preset', String(product.id || ''));
    return url.toString();
  };

  const handleShareProduct = async (product: any) => {
    if (typeof window === 'undefined') return;
    const shareUrl = getProductShareUrl(product);
    const alertFn = (window as any).showBeautifulAlert;

    try {
      const shareData = {
        title: product.name || 'Bear has flower',
        text: product.description || 'ดูสินค้าจาก Bear has flower',
        url: shareUrl,
      };

      if (navigator.share) {
        await navigator.share(shareData);
        return;
      }

      if (navigator.clipboard) {
        await navigator.clipboard.writeText(shareUrl);
        alertFn?.('คัดลอกลิงก์สินค้าเรียบร้อยแล้ว', 'success', 'แชร์สินค้า');
        return;
      }

      window.prompt('คัดลอกลิงก์สินค้า', shareUrl);
    } catch (err: any) {
      if (err?.name === 'AbortError') return;
      console.error('Failed to share product:', err);
      alertFn?.('ไม่สามารถแชร์สินค้าได้ กรุณาลองใหม่อีกครั้ง', 'error', 'แชร์ไม่สำเร็จ');
    }
  };

  const handleManageEdit = (product: any) => {
    if (typeof window === 'undefined') return;
    const productType = detectProductStudioType(product);
    const productWithType = { ...product, type: productType };
    sessionStorage.setItem(EDIT_KEY, JSON.stringify(productWithType));
    sessionStorage.setItem(EDIT_ID_KEY, product.id);
    sessionStorage.setItem(EDIT_TYPE_KEY, productType);
    localStorage.removeItem('bear_flower_create_prod_glitter_rose');
    localStorage.removeItem('bear_flower_create_prod_velvet_flower');
    localStorage.removeItem('bear_flower_create_prod_artificial_flowers');
    localStorage.removeItem('bear_flower_create_prod_Money_Bouquet');
    localStorage.removeItem('bear_flower_create_prod_Design_flower');
    window.location.assign(`/admin/create-product/${productType}?edit=true`);
  };

  const handleToggleRecommended = async (product: any) => {
    const nextValue = !Boolean(product?.isRecommended);
    // Optimistic update
    setManageProducts((prev) =>
      prev.map((item) => (item.id === product.id ? { ...item, isRecommended: nextValue } : item))
    );
    try {
      await updateDoc(doc(db, 'products', product.id), {
        isRecommended: nextValue,
      });
    } catch (e) {
      console.error('Failed to update recommended status:', e);
      // Rollback on failure
      setManageProducts((prev) =>
        prev.map((item) => (item.id === product.id ? { ...item, isRecommended: !nextValue } : item))
      );
      const alertFn = (window as any).showBeautifulAlert;
      if (alertFn) {
        alertFn('ไม่สามารถอัปเดตสถานะสินค้าแนะนำได้', 'error', 'เกิดข้อผิดพลาด');
      }
    }
  };

  const handleManageDelete = async (productId: string) => {
    if (typeof window === 'undefined') return;
    const confirmFn = (window as any).showBeautifulConfirm;
    const confirmed = confirmFn
      ? await confirmFn('ต้องการลบสินค้านี้หรือไม่?', 'ยืนยันการลบ')
      : window.confirm('ต้องการลบสินค้านี้หรือไม่?');
    if (!confirmed) return;

    try {
      await deleteDoc(doc(db, 'products', productId));
      setManageProducts((prev) => prev.filter((item) => item.id !== productId));
      const alertFn = (window as any).showBeautifulAlert;
      if (alertFn) {
        alertFn('ลบสินค้าเรียบร้อยแล้ว', 'success', 'ลบสำเร็จ');
      }
    } catch (e) {
      console.error('Failed to delete product:', e);
      const alertFn = (window as any).showBeautifulAlert;
      if (alertFn) {
        alertFn('เกิดข้อผิดพลาดในการลบสินค้า', 'error', 'ลบไม่สำเร็จ');
      }
    }
  };

  return (
    <div className="admin-dashboard">
        <div className="dashboard-container">

          <style>{`
        .admin-dashboard {
          background: rgba(255, 252, 253, 0.9);
          font-family: 'Noto Sans Thai', sans-serif;
          color: #5c4738;
          padding: 24px;
          border-radius: 28px;
          box-shadow: 0 24px 60px rgba(80, 50, 57, 0.08);
          border: 1px solid rgba(219, 138, 158, 0.1);
        }

        .dashboard-container {
          max-width: 1240px;
          margin: 0 auto;
        }

        .admin-page-header {
          display: flex;
          justify-content: space-between;
          align-items: flex-start;
          gap: 16px;
          margin-bottom: 28px;
        }

        .admin-page-title-block {
          display: flex;
          flex-direction: column;
          gap: 10px;
        }

        @media (max-width: 767px) {
          .admin-page-title-block {
            flex-direction: row;
            align-items: center;
            justify-content: space-between;
            flex-wrap: wrap;
          }
          .admin-page-title {
            order: 1;
          }
          .admin-page-badge {
            order: 2;
          }
          .admin-page-subtitle {
            order: 3;
            width: 100%;
          }
        }

        .admin-page-badge {
          display: inline-flex;
          padding: 8px 14px;
          border-radius: 999px;
          background: #fff1f5;
          color: #ea678f;
          font-size: 0.8rem;
          font-weight: 700;
          margin-bottom: 12px;
        }

        .admin-page-title {
          font-size: clamp(1.7rem, 3vw, 2.2rem);
          line-height: 1.1;
          color: #2d2227;
          margin: 0;
        }

        .admin-page-subtitle {
          color: #8f7d83;
          font-size: 0.95rem;
          margin: 10px 0 0;
        }

        @media (max-width: 768px) {
          .admin-dashboard {
            padding: 16px !important;
            border-radius: 22px !important;
          }

          .admin-page-header {
            margin-bottom: 18px !important;
          }

          .page-wrap {
            width: 100% !important;
            max-width: 100% !important;
          }
        }

        .option-select-screen {
          max-width: 100%;
          margin: 24px auto;
          padding: 0;
          text-align: center;
        }
        .option-select-screen h2 {
          font-size: 1.8rem;
          color: var(--deep-brown);
          margin-bottom: 8px;
        }
        .option-select-screen .subtitle {
          color: var(--text-muted);
          font-size: 0.95rem;
          margin-bottom: 40px;
        }
        .options-grid {
          display: grid;
          grid-template-columns: repeat(4, 1fr);
          gap: 30px;
          margin-top: 20px;
        }
        @media (max-width: 1100px) {
          .options-grid {
            grid-template-columns: repeat(2, 1fr);
          }
        }
        @media (max-width: 600px) {
          .options-grid {
            grid-template-columns: repeat(2, minmax(0, 1fr));
            gap: 12px;
          }
        }
        .option-card {
          background: #fff;
          border-radius: 24px;
          padding: 0;
          overflow: hidden;
          box-shadow: 0 10px 30px rgba(219, 138, 158, 0.05);
          border: 2px solid transparent;
          cursor: pointer;
          transition: all 0.3s cubic-bezier(0.4, 0, 0.2, 1);
          display: flex;
          flex-direction: column;
          align-items: center;
        }
        .option-card:not(.disabled):hover {
          border-color: var(--rose-gold);
          transform: translateY(-8px);
          box-shadow: 0 15px 40px rgba(219, 138, 158, 0.12);
        }
        .option-card.disabled {
          background: #fdfafb;
          border: 1px dashed rgba(219, 138, 158, 0.2);
          cursor: not-allowed;
          opacity: 0.85;
        }
        .option-icon {
          font-size: 3.5rem;
          margin-bottom: 20px;
        }
        .option-image {
          width: 100%;
          aspect-ratio: 4 / 3;
          border-radius: 16px;
          object-fit: cover;
          border: 1px solid rgba(219, 138, 158, 0.18);
        }
        .reference-option-image {
          position: relative;
          width: 100%;
          aspect-ratio: 4 / 3;
          margin-bottom: 0;
          overflow: hidden;
          border-radius: 0;
        }
        .reference-option-image .option-image {
          height: 100%;
          margin: 0;
          border: 0;
        }
        .reference-option-overlay {
          position: absolute;
          inset: 0;
          display: flex;
          align-items: flex-end;
          padding: 18px;
          background: linear-gradient(to top, rgba(30, 10, 0, .72), transparent 70%);
          color: #fff;
          font-size: 1.1rem;
          font-weight: 700;
          line-height: 1.25;
          text-align: left;
        }
        .option-card h3 {
          font-size: 1.3rem;
          color: var(--deep-brown);
          margin-bottom: 12px;
        }
        .option-card p {
          font-size: 0.88rem;
          color: var(--text-muted);
          line-height: 1.6;
          margin-bottom: 25px;
          flex-grow: 1;
        }
        .option-badge {
          font-size: 0.85rem;
          font-weight: 700;
          padding: 10px 24px;
          border-radius: 12px;
          margin: 16px;
          width: calc(100% - 32px);
          text-align: center;
        }
        .option-badge.active {
          background: var(--rose-gold);
          color: #fff;
          box-shadow: 0 5px 15px rgba(219, 138, 158, 0.2);
        }
        .option-badge.locked {
          background: #eae1e3;
          color: #8c7b7f;
        }
        @media (max-width: 600px) {
          .option-card {
            padding: 0;
            border-radius: 16px;
          }
          .reference-option-image {
            margin-bottom: 0;
            border-radius: 0;
          }
          .reference-option-overlay {
            padding: 10px;
            font-size: 0.85rem;
          }
          .option-badge {
            font-size: 0.72rem;
            padding: 7px 10px;
            margin: 10px;
            width: calc(100% - 20px);
            text-align: center;
          }
        }

        /* cover uploader styling */
        .cover-image-uploader-container {
          width: 100%;
        }
        .remove-preview-btn:hover {
          background: #e74c3c !important;
        }

        /* manage products screen */
        .manage-screen {
          max-width: 1200px;
          margin: 0 auto;
          /* Keep spacing consistent with other pages */
          padding: 0 0 60px;
          width: 100%;
        }
        .manage-header {
          display: flex;
          align-items: flex-start;
          justify-content: space-between;
          gap: 16px;
          margin-bottom: 10px;
        }

        @media (max-width: 767px) {
          .manage-header > div {
            display: flex;
            flex-direction: row;
            align-items: center;
            justify-content: space-between;
            flex-wrap: wrap;
            width: 100%;
          }
          .manage-header .admin-page-title {
            order: 1;
          }
          .manage-header .admin-page-badge {
            order: 2;
          }
          .manage-header .admin-page-subtitle {
            order: 3;
            width: 100%;
          }
        }
        .manage-create-btn {
          border: none;
          background: var(--rose-gold);
          color: #fff;
          font-weight: 600;
          padding: 10px 18px;
          border-radius: 14px;
          cursor: pointer;
          box-shadow: 0 6px 18px rgba(219, 138, 158, 0.2);
          transition: all var(--transition);
        }
        .manage-create-btn:hover {
          transform: translateY(-1px);
          box-shadow: 0 10px 24px rgba(219, 138, 158, 0.28);
        }
        .manage-count {
          font-size: 0.9rem;
          color: var(--text-muted);
          margin-bottom: 20px;
        }
        .manage-category-bar {
          display: flex;
          flex-wrap: wrap;
          gap: 10px;
          margin: 14px 0 18px;
        }
        .manage-category-chip {
          display: inline-flex;
          align-items: center;
          gap: 7px;
          padding: 8px 16px;
          border-radius: 999px;
          border: 1.5px solid rgba(219, 138, 158, 0.25);
          background: #fff;
          color: var(--deep-brown);
          font-family: 'Noto Sans Thai', sans-serif;
          font-size: 0.88rem;
          font-weight: 500;
          cursor: pointer;
          white-space: nowrap;
          transition: all 0.2s ease;
        }
        .manage-category-chip:hover {
          border-color: var(--rose-gold);
          background: #fff6f8;
        }
        .manage-category-chip.active {
          background: var(--rose-gold);
          border-color: var(--rose-gold);
          color: #fff;
          box-shadow: 0 6px 16px rgba(219, 138, 158, 0.28);
        }
        .manage-category-chip-count {
          font-size: 0.76rem;
          font-weight: 600;
          padding: 1px 7px;
          border-radius: 999px;
          background: rgba(219, 138, 158, 0.14);
          color: var(--mid-brown);
        }
        .manage-category-chip.active .manage-category-chip-count {
          background: rgba(255, 255, 255, 0.25);
          color: #fff;
        }
        .manage-empty {
          padding: 40px 20px;
          text-align: center;
          color: var(--text-muted);
          background: #fff;
          border-radius: 20px;
          border: 1.5px dashed rgba(219, 138, 158, 0.25);
        }
        @media (max-width: 767px) {
          .manage-category-bar {
            flex-wrap: nowrap;
            overflow-x: auto;
            padding-bottom: 4px;
            -webkit-overflow-scrolling: touch;
          }
          .manage-category-chip {
            flex-shrink: 0;
            padding: 7px 14px;
            font-size: 0.82rem;
          }
        }
        .manage-loading {
          padding: 30px 0;
          text-align: center;
          color: var(--text-muted);
        }
        .manage-grid {
          display: grid;
          grid-template-columns: repeat(auto-fill, minmax(260px, 1fr));
          gap: 22px;
        }

        .manage-card {
          background: #fff;
          border-radius: 22px;
          overflow: hidden;
          box-shadow: 0 10px 30px rgba(80, 50, 57, 0.08);
          border: 1px solid rgba(219, 138, 158, 0.1);
          display: flex;
          flex-direction: column;
        }
        .manage-image {
          position: relative;
          aspect-ratio: 1;
          background: #f7eef0;
          overflow: hidden;
        }
        .manage-image img {
          width: 100%;
          height: 100%;
          object-fit: cover;
        }
        .manage-placeholder {
          width: 100%;
          height: 100%;
          display: flex;
          align-items: center;
          justify-content: center;
          font-size: 2.6rem;
          color: #d9b1bc;
        }
        .manage-badge {
          position: absolute;
          top: 12px;
          right: 12px;
          background: #F29F0C;
          padding: 4px 12px;
          border-radius: 999px;
          font-size: 0.72rem;
          font-weight: 600;
          color: #fff;
        }
        .manage-badge-ready {
          background: #17A34A;
          color: #fff;
        }
        .manage-info {
          padding: 16px 16px 18px;
          display: flex;
          flex-direction: column;
          gap: 8px;
        }
        .manage-name {
          font-size: 1rem;
          font-weight: 600;
          color: var(--deep-brown);
        }
        .manage-desc {
          font-size: 0.78rem;
          color: var(--text-muted);
          line-height: 1.5;
        }
        .manage-footer {
          display: flex;
          align-items: center;
          justify-content: space-between;
          gap: 10px;
          margin-top: 6px;
        }
        .manage-price {
          font-size: 1.1rem;
          font-weight: 700;
          color: var(--rose-gold);
        }
        .manage-price span {
          font-size: 0.7rem;
          color: var(--text-muted);
          margin-left: 4px;
        }
        .manage-actions {
          display: flex;
          gap: 6px;
          margin-left: auto;
        }
        .manage-actions .admin-btn {
          width: 34px;
          height: 34px;
          padding: 0;
          border-radius: 12px;
          display: inline-flex;
          align-items: center;
          justify-content: center;
          flex-shrink: 0;
        }
        .manage-actions .admin-btn svg {
          width: 16px;
          height: 16px;
          stroke-width: 2.2;
        }
        .manage-actions .admin-btn.share {
          border-color: rgba(52, 152, 219, 0.38);
          color: #2f75b5;
          background: #f4f9ff;
        }
        .manage-actions .admin-btn.share:hover {
          background: #eaf4ff;
        }
        .manage-actions .admin-btn.recommend {
          border-color: rgba(217, 155, 38, 0.35);
          color: #b57b10;
          background: #fffdf5;
        }
        .manage-actions .admin-btn.recommend:hover {
          background: #fff6db;
        }
        .manage-actions .admin-btn.recommend.active {
          border-color: #d99b26;
          background: #f5b301;
          color: #fff;
        }
        .manage-rec-pill {
          position: absolute;
          bottom: 10px;
          left: 10px;
          display: inline-flex;
          align-items: center;
          gap: 4px;
          padding: 4px 10px;
          border-radius: 999px;
          background: rgba(245, 179, 1, 0.94);
          color: #fff;
          font-size: 0.72rem;
          font-weight: 700;
          box-shadow: 0 4px 12px rgba(0, 0, 0, 0.16);
          z-index: 2;
        }
        @media (max-width: 600px) {
          .manage-grid {
            grid-template-columns: repeat(2, minmax(0, 1fr));
            gap: 16px;
          }
          .manage-desc {
            display: none;
          }
          .manage-footer {
            flex-direction: row;
            align-items: center;
            gap: 6px;
            flex-wrap: nowrap;
            justify-content: space-between;
          }
          .manage-price {
            font-size: 0.90rem !important;
            white-space: nowrap;
            flex-shrink: 0;
          }
          .manage-price span {
            font-size: 0.56rem !important;
            margin-left: 2px;
          }
          .manage-actions {
            display: flex;
            justify-content: flex-end;
            gap: 3px;
            flex-shrink: 0;
            margin-left: auto;
          }
          .manage-actions .admin-btn {
            width: 22px !important;
            height: 22px !important;
            padding: 0 !important;
            border-radius: 7px !important;
          }
          .manage-actions .admin-btn svg {
            width: 13px !important;
            height: 13px !important;
            stroke-width: 2 !important;
          }
        }
      `}</style>

          {viewMode !== 'manage' ? (
            <div className="admin-page-header">
              <div className="admin-page-title-block">
                <h1 className="admin-page-title">สร้างสินค้า</h1>
                <p className="admin-page-subtitle">
                  สร้างสินค้าใหม่หรือเลือก workflow ที่ต้องการ
                </p>
              </div>
            </div>
          ) : null}

          {viewMode === 'manage' ? (
            <div className="manage-screen">
              <div className="manage-header">
                <div className="admin-page-title-block">
                  <h1 className="admin-page-title">จัดเก็บสินค้า</h1>
                  <p className="admin-page-subtitle">รายการสินค้าที่สร้างไว้ทั้งหมด</p>
                </div>
              </div>

              <div className="manage-category-bar" role="tablist" aria-label="เลือกหมวดหมู่สินค้า">
                {manageCategoryOptions.map((cat) => {
                  const count = cat.key === 'all' ? manageProducts.length : (manageCategoryCounts[cat.key] || 0);
                  const isActive = manageCategoryFilter === cat.key;
                  return (
                    <button
                      key={cat.key}
                      type="button"
                      role="tab"
                      aria-selected={isActive}
                      className={`manage-category-chip ${isActive ? 'active' : ''}`}
                      onClick={() => setManageCategoryFilter(cat.key)}
                    >
                      <span>{cat.label}</span>
                      <span className="manage-category-chip-count">{count}</span>
                    </button>
                  );
                })}
              </div>

              <div className="manage-count">
                {manageCategoryFilter === 'all'
                  ? `ทั้งหมด ${manageProducts.length} รายการ`
                  : `แสดง ${filteredManageProducts.length} จาก ${manageProducts.length} รายการ`}
              </div>

              {manageLoading ? (
                <div className="manage-loading">กำลังโหลดสินค้า...</div>
              ) : filteredManageProducts.length === 0 ? (
                <div className="manage-empty">ยังไม่มีสินค้าในหมวดหมู่นี้</div>
              ) : (
                <div className="manage-grid">
                  {filteredManageProducts.map((product) => (
                    <article className="manage-card" key={product.id}>
                      <div className="manage-image">
                        {product.coverImage ? (
                          <img src={product.coverImage} alt={product.name} />
                        ) : (
                          <div className="manage-placeholder">🌹</div>
                        )}
                        {product.badge ? <span className={`manage-badge ${product.badge.includes('พร้อมส่ง') ? 'manage-badge-ready' : ''}`}>{product.badge}</span> : null}
                        {product.isRecommended ? <span className="manage-rec-pill">★ แนะนำ</span> : null}

                      </div>
                      <div className="manage-info">
                        <div className="manage-name">{product.name}</div>
                        <div className="manage-desc">{product.description}</div>
                        <div className="manage-footer">
                          <div className="manage-price">
                            {formatPrice(product.price)} <span>บาท</span>
                          </div>
                          <div className="manage-actions">
                            <button
                              className={`admin-btn recommend ${product.isRecommended ? 'active' : ''}`}
                              type="button"
                              aria-label={product.isRecommended ? 'ยกเลิกสินค้าแนะนำ' : 'ตั้งเป็นสินค้าแนะนำ'}
                              title={product.isRecommended ? 'ยกเลิกสินค้าแนะนำ' : 'ตั้งเป็นสินค้าแนะนำ'}
                              onClick={() => handleToggleRecommended(product)}
                            >
                              <svg viewBox="0 0 24 24" fill={product.isRecommended ? 'currentColor' : 'none'} stroke="currentColor" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                                <polygon points="12 2 15.09 8.26 22 9.27 17 14.14 18.18 21.02 12 17.77 5.82 21.02 7 14.14 2 9.27 8.91 8.26 12 2" />
                              </svg>
                            </button>
                            <button className="admin-btn share" type="button" aria-label="แชร์สินค้า" title="แชร์สินค้า" onClick={() => handleShareProduct(product)}>
                              <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                                <circle cx="18" cy="5" r="3" />
                                <circle cx="6" cy="12" r="3" />
                                <circle cx="18" cy="19" r="3" />
                                <path d="M8.59 13.51l6.83 3.98" />
                                <path d="M15.41 6.51L8.59 10.49" />
                              </svg>
                            </button>
                            <button className="admin-btn edit" type="button" aria-label="แก้ไขสินค้า" title="แก้ไขสินค้า" onClick={() => handleManageEdit(product)}>
                              <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                                <path d="M12 20h9" />
                                <path d="M16.5 3.5a2.12 2.12 0 0 1 3 3L7 19l-4 1 1-4Z" />
                              </svg>
                            </button>
                            <button className="admin-btn delete" type="button" aria-label="ลบสินค้า" title="ลบสินค้า" onClick={() => handleManageDelete(product.id)}>
                              <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                                <path d="M3 6h18" />
                                <path d="M8 6V4h8v2" />
                                <path d="M19 6l-1 14H6L5 6" />
                                <path d="M10 11v5" />
                                <path d="M14 11v5" />
                              </svg>
                            </button>
                          </div>
                        </div>
                      </div>
                    </article>
                  ))}
                </div>
              )}
            </div>
          ) : viewMode === 'select' ? (
            /* Screen A: Select product type */
            <div className="option-select-screen">
              <div className="options-grid">
                <div className="option-card" onClick={() => {
                  if (typeof window !== 'undefined') {
                    window.location.href = '/admin/create-product/glitter_rose';
                  }
                }}>
                  <div className="reference-option-image">
                    <img className="option-image" src="/images/กุหลาบกลิดเตอร์.webp" alt="ช่อดอกกุหลาบกลิตเตอร์" />
                    <div className="reference-option-overlay">ช่อดอกกุหลาบ<br />กลิตเตอร์</div>
                  </div>
                </div>

                <div className="option-card" onClick={() => {
                  if (typeof window !== 'undefined') {
                    window.location.href = '/admin/create-product/velvet_flower';
                  }
                }}>
                  <div className="reference-option-image">
                    <img className="option-image" src="/images/ดอกไม้ลวดกำมะหยี่.webp" alt="ดอกไม้ลวดกำมะหยี่" />
                    <div className="reference-option-overlay">ดอกไม้ลวด<br />กำมะหยี่</div>
                  </div>
                </div>

                <div className="option-card" onClick={() => {
                  if (typeof window !== 'undefined') {
                    window.location.href = '/admin/create-product/artificial_flowers';
                  }
                }}>
                  <div className="reference-option-image">
                    <img className="option-image" src="/images/ดอกไม้ประดิษฐ์.webp" alt="ดอกไม้ประดิษฐ์" />
                    <div className="reference-option-overlay">ดอกไม้<br />ประดิษฐ์</div>
                  </div>
                </div>

                <div
                  className="option-card"
                  data-reference-card="true"
                  onClick={() => window.location.assign('/admin/create-product/Money_Bouquet')}
                >
                  <div className="reference-option-image">
                    <img className="option-image" src="/images/ดอกไม้ธนบัตร.jpg" alt="ดอกไม้ธนบัตร" />
                    <div className="reference-option-overlay">ดอกไม้ธนบัตร</div>
                  </div>
                </div>

                <div
                  className="option-card"
                  data-reference-card="true"
                  onClick={() => window.location.assign('/admin/create-product/Design_flower')}
                >
                  <div className="reference-option-image">
                    <img className="option-image" src="/images/Reference.jpg" alt="ออกแบบช่อดอกไม้ตาม Reference" />
                    <div className="reference-option-overlay">ออกแบบช่อดอกไม้<br />ตาม Reference</div>
                  </div>
                </div>
              </div>
            </div>
          ) : (
            /* Screen B: Glitter Rose Form (exactly matching glitter_rose/page.tsx size, styling & design) */
            <div dangerouslySetInnerHTML={{
              __html: `
          <div class="page-wrap" style="padding-top: 20px; padding-left: 0; padding-right: 0;">

            <!-- Stepper -->
            <div class="stepper-outer" style="${selectedType !== 'glitter_rose' ? 'display: none;' : ''}">
              <div class="stepper-container" id="stepper">
                <div class="stepper-line"></div>
                <div class="step active" data-step="1" style="${selectedType === 'velvet_flower' || selectedType === 'artificial_flowers' || selectedType === 'Design_flower' || selectedType === 'design_flower' ? 'display: none;' : ''}">
                  <div class="step-circle">1</div>
                  <span class="step-label">Rose</span>
                </div>
                <div class="step" data-step="2" style="${selectedType === 'velvet_flower' || selectedType === 'artificial_flowers' || selectedType === 'Design_flower' || selectedType === 'design_flower' ? 'display: none;' : ''}">
                  <div class="step-circle">2</div>
                  <span class="step-label">Secondary Layer</span>
                </div>
                <div class="step" data-step="3" style="${selectedType === 'velvet_flower' || selectedType === 'artificial_flowers' || selectedType === 'Design_flower' || selectedType === 'design_flower' ? 'display: none;' : ''}">
                  <div class="step-circle">3</div>
                  <span class="step-label">Paper</span>
                </div>
                <div class="step" data-step="4" style="${selectedType === 'velvet_flower' || selectedType === 'artificial_flowers' || selectedType === 'Design_flower' || selectedType === 'design_flower' ? 'display: none;' : ''}">
                  <div class="step-circle">4</div>
                  <span class="step-label step-label-no-wrap">Decorations</span>
                </div>
                <div class="step" data-step="5">
                  <div class="step-circle">5</div>
                  <span class="step-label">Showcase Settings</span>
                </div>
              </div>
            </div>

            <!-- Elements Chosen Summary -->
            <div class="order-summary" id="order-summary" style="${selectedType !== 'glitter_rose' ? 'display: none;' : ''}">
              <span class="summary-label">องค์ประกอบช่อดอกไม้ที่กำหนด</span>
              <div class="summary-chips" id="summary-chips">
                <span class="summary-empty">ยังไม่ได้เลือกองค์ประกอบสินค้า...</span>
              </div>
            </div>

            <!-- Main Interactive Selector Box -->
            <div class="main-box" id="main-box" style="margin-bottom: 24px;"></div>

            <!-- Selection Control Bar -->
            <div class="selection-bar" style="justify-content: flex-end; margin-bottom: 40px;">
              <div class="btn-group">
                <button class="btn-back" id="btn-prev-step" onclick="prevStep()">ก่อนหน้า</button>
                <button class="btn-next" id="btn-next-step" onclick="nextStep()">ถัดไป</button>
              </div>
            </div>

          </div><!-- /.page-wrap -->

          <!-- Sticky Bottom Mobile Bar -->
          <div class="sticky-bottom" id="sticky-bottom">
            <div class="sticky-btn-row">
              <button class="sticky-prev" id="sticky-prev-btn" onclick="prevStep()">←</button>
              <button class="sticky-next" id="sticky-next-btn" onclick="nextStep()">ถัดไป</button>
            </div>
          </div>
          `
            }} />
          )}
        </div>
    </div>
  );
}

export default ProductStudioPage;

'use client';

import { useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import { createPortal } from 'react-dom';
import { auth } from '@/lib/firebase';
import { onAuthStateChanged, signOut, User } from 'firebase/auth';
import { checkIsAdmin } from '@/lib/admin';
import { syncUserLikedItems } from '@/lib/userActivity';
import StoreClosedNotice from '@/components/StoreClosedNotice';

function HeroStoreClosedNotice() {
  const [mountNode, setMountNode] = useState<HTMLElement | null>(null);

  useEffect(() => {
    setMountNode(document.getElementById('store-closed-notice-mount'));
  }, []);

  if (!mountNode) return null;
  return createPortal(<StoreClosedNotice />, mountNode);
}

const DELIVERY_FILTER_OPTIONS = [
  { key: '1h', label: 'ส่งใน 1 ชั่วโมง' },
  { key: '2h', label: 'ส่งใน 2 ชั่วโมง' },
  { key: '3h', label: 'ส่งใน 3 ชั่วโมง' },
  { key: '4h', label: 'ส่งใน 4 ชั่วโมง' },
  { key: '1d', label: 'ส่งใน 1 วัน' },
  { key: '4d', label: 'ส่งใน 4 วัน' },
] as const;

const DELIVERY_FILTER_KEYS = DELIVERY_FILTER_OPTIONS.map((option) => option.key);
const DELIVERY_FILTER_HTML = DELIVERY_FILTER_OPTIONS.map((option) => `
            <label class="delivery-filter-checkbox-wrapper">
              <input type="checkbox" class="delivery-filter-checkbox-input" data-filter-type="${option.key}" onchange="toggleDeliveryFilter('${option.key}', this.checked)" />
              <span class="delivery-filter-checkbox-custom"></span>
              <span class="delivery-filter-checkbox-label">${option.label}</span>
            </label>`).join('');

// Module-level product cache: survives client-side navigation (component unmount/remount)
let _cachedProductsSignature = '';
let _cachedProductsList: any[] | null = null;

function updateUserAuthDOM(u: User | null, admin: boolean) {
  if (typeof window === 'undefined') return;
  (window as any).__currentUser = u;
  (window as any).__isAdmin = admin;

  const profileDropdown = document.getElementById('profile-dropdown');
  if (profileDropdown) {
    if (u) {
      const emailOrName = (u.email ? u.email.split('@')[0] : '') || u.displayName || u.phoneNumber || 'User';
      const safeName = emailOrName.replace(/[<>&"]/g, '');
      profileDropdown.innerHTML = `
        <div class="profile-dropdown-header">
          <span class="user-id-label">ผู้ใช้งาน</span>
          <span class="user-id-val">${safeName}</span>
        </div>
        <div class="profile-dropdown-divider"></div>
        ${admin ? `
          <a href="/admin" class="profile-dropdown-item admin-link">
            <svg viewBox="0 0 24 24" fill="currentColor" style="width: 16px; height: 16px;">
              <path d="M19.9 12.66a1 1 0 0 1 0-1.32l1.28-1.44a1 1 0 0 0 .12-1.17l-2-3.46a1 1 0 0 0-1.07-.48l-1.88.38a1 1 0 0 1-1.15-.66l-.61-1.83a1 1 0 0 0-.95-.68h-4a1 1 0 0 0-1 .68l-.56 1.83a1 1 0 0 1-1.15.66L5 4.79a1 1 0 0 0-1 .48L2 8.73a1 1 0 0 0 .1 1.17l1.27 1.44a1 1 0 0 1 0 1.32L2.1 14.1a1 1 0 0 0-.1 1.17l2 3.46a1 1 0 0 0 1.07.48l1.88-.38a1 1 0 0 1 1.15.66l.61 1.83a1 1 0 0 0 1 .68h4a1 1 0 0 0 .95-.68l.61-1.83a1 1 0 0 1 1.15-.66l1.88.38a1 1 0 0 0 1.07-.48l2-3.46a1 1 0 0 0-.12-1.17ZM18.41 14l.8.9l-1.28 2.22l-1.18-.24a3 3 0 0 0-3.45 2L12.92 20h-2.56L10 18.86a3 3 0 0 0-3.45-2l-1.18.24l-1.3-2.21l.8-.9a3 3 0 0 0 0-4l-.8-.9l1.28-2.2l1.18.24a3 3 0 0 0 3.45-2L10.36 4h2.56l.38 1.14a3 3 0 0 0 3.45 2l1.18-.24l1.28 2.22l-.8.9a3 3 0 0 0 0 3.98m-6.77-6a4 4 0 1 0 4 4a4 4 0 0 0-4-4m0 6a2 2 0 1 1 2-2a2 2 0 0 1-2 2"></path>
            </svg>
            <span>ระบบหลังบ้าน</span>
          </a>
        ` : ''}
        <button class="profile-dropdown-item logout-btn" onclick="handleLogout()">
          <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" style="width: 16px; height: 16px;">
            <path d="M9 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h4"></path>
            <polyline points="16 17 21 12 16 7"></polyline>
            <line x1="21" y1="12" x2="9" y2="12"></line>
          </svg>
          <span>ออกจากระบบ</span>
        </button>
      `;
    } else {
      profileDropdown.innerHTML = `
        <div class="profile-dropdown-header no-border">
          <span class="welcome-text">ยินดีต้อนรับ</span>
        </div>
        <a href="/login" class="profile-dropdown-item login-link">
          <span>เข้าสู่ระบบ / สมัครสมาชิก</span>
        </a>
      `;
    }
  }

  const drawerUserInfo = document.getElementById('drawer-user-info');
  if (drawerUserInfo) {
    if (u) {
      const emailOrName = (u.email ? u.email.split('@')[0] : '') || u.displayName || u.phoneNumber || 'User';
      const safeName = emailOrName.replace(/[<>&"]/g, '');
      drawerUserInfo.innerHTML = `
        <div style="padding: 10px 10px; margin-bottom: 10px; font-size: 1rem; color: #a08a8e; border-bottom: 1px solid #fdf5f6; text-align: left;">
          ID: <span style="color: #db8a9e; font-weight: 600;">${safeName}</span>
        </div>
      `;
    } else {
      drawerUserInfo.innerHTML = '';
    }
  }

  const drawerAdminLink = document.getElementById('drawer-admin-link');
  if (drawerAdminLink) {
    if (admin) {
      drawerAdminLink.innerHTML = `
        <a href="/admin" class="drawer-link" style="color: var(--rose-gold); font-weight: 600; border-bottom: 1px dashed #fdf5f6; margin-bottom: 10px; padding-bottom: 12px;">
          <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round">
            <rect x="3" y="3" width="18" height="18" rx="2" ry="2"></rect>
            <line x1="9" y1="3" x2="9" y2="21"></line>
          </svg>
          ระบบหลังบ้าน (Admin)
        </a>
      `;
    } else {
      drawerAdminLink.innerHTML = '';
    }
  }

  const drawerAuthBtnWrap = document.getElementById('drawer-auth-btn-wrap');
  if (drawerAuthBtnWrap) {
    if (u) {
      drawerAuthBtnWrap.innerHTML = `
        <button onclick="handleLogout()" class="drawer-logout-btn">
          <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
            <path d="M9 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h4"></path>
            <polyline points="16 17 21 12 16 7"></polyline>
            <line x1="21" y1="12" x2="9" y2="12"></line>
          </svg>
          ออกจากระบบ
        </button>
      `;
    } else {
      drawerAuthBtnWrap.innerHTML = `
        <a href="/login" class="drawer-link">
          <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
            <path d="M15 3h4a2 2 0 0 1 2 2v14a2 2 0 0 1-2 2h-4"></path>
            <polyline points="10 17 15 12 10 7"></polyline>
            <line x1="15" y1="12" x2="3" y2="12"></line>
          </svg>
          เข้าสู่ระบบ / สมัครสมาชิก
        </a>
      `;
    }
  }
}

export default function ClientPage({ initialProductHtml }: { initialProductHtml?: string }) {
  const router = useRouter();

  useEffect(() => {
    if (typeof window !== 'undefined') {
      (window as any).__appRouter = router;
      const shouldShow = sessionStorage.getItem('show_welcome_popup') === 'true';
      if (shouldShow) {
        sessionStorage.removeItem('show_welcome_popup');
        const popup = document.getElementById('welcome-popup-overlay');
        if (popup) popup.style.display = 'flex';
      }
    }
  }, [router]);

  useEffect(() => {
    const syncAuth = async (u: User | null) => {
      let admin = false;
      if (u) {
        admin = await checkIsAdmin(u.uid, u.displayName, u.email);
      }
      updateUserAuthDOM(u, admin);
    };

    if (auth.currentUser) {
      syncAuth(auth.currentUser);
    }

    const unsubscribe = onAuthStateChanged(auth, async (u) => {
      await syncAuth(u);
    });
    return () => unsubscribe();
  }, []);

  // Expose React Firebase helper for fetching products on Home page
  useEffect(() => {
    if (typeof window !== 'undefined') {
      (window as any).fetchDynamicProductsHelper = async () => {
        try {
          const { db } = await import('@/lib/firebase');
          const { collection, getDocs, query, orderBy } = await import('firebase/firestore');
          const q = query(collection(db, 'products'), orderBy('createdAt', 'desc'));
          const snap = await getDocs(q);
          const products: any[] = [];
          snap.forEach(doc => {
            products.push({ id: doc.id, ...doc.data() });
          });
          return products;
        } catch (e) {
          console.error("fetchDynamicProductsHelper Error:", e);
          return [];
        }
      };
    }
  }, []);

  useEffect(() => {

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
              <h3 class="beautiful-alert-title"></h3>
              <p class="beautiful-alert-message"></p>
              <div class="beautiful-alert-buttons">
                <button class="beautiful-alert-btn confirm-btn">ตกลง</button>
              </div>
            </div>
          `;
          // Set text safely via DOM (prevents XSS from Firestore data)
          const titleEl = overlay.querySelector('.beautiful-alert-title');
          const msgEl = overlay.querySelector('.beautiful-alert-message');
          if (titleEl) titleEl.textContent = title;
          if (msgEl) msgEl.textContent = message;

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
              <h3 class="beautiful-alert-title"></h3>
              <p class="beautiful-alert-message"></p>
              <div class="beautiful-alert-buttons confirm-layout">
                <button class="beautiful-alert-btn cancel-btn">ยกเลิก</button>
                <button class="beautiful-alert-btn confirm-btn">ตกลง</button>
              </div>
            </div>
          `;
          // Set text safely via DOM (prevents XSS)
          const titleEl = overlay.querySelector('.beautiful-alert-title');
          const msgEl = overlay.querySelector('.beautiful-alert-message');
          if (titleEl) titleEl.textContent = title;
          if (msgEl) msgEl.textContent = message;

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

    if (typeof window !== 'undefined') {
      (window as any).adminEditProduct = function (productId: string) {
        if (!(window as any).__isAdmin) return;
        const cache = (window as any).__adminProductCache || {};
        const product = cache[productId];
        if (!product) {
          (window as any).showBeautifulAlert('ไม่พบข้อมูลสินค้า', 'error', 'แก้ไขไม่สำเร็จ');
          return;
        }
        sessionStorage.setItem('bear_flower_edit_product', JSON.stringify(product));
        sessionStorage.setItem('bear_flower_edit_product_id', productId);
        window.location.href = '/admin/create-product?edit=true';
      };

      (window as any).adminDeleteProduct = async function (productId: string, buttonEl: any) {
        if (!(window as any).__isAdmin) return;
        const confirmed = await (window as any).showBeautifulConfirm('ต้องการลบสินค้านี้หรือไม่?', 'ยืนยันการลบ');
        if (!confirmed) return;

        try {
          const { db } = await import('@/lib/firebase');
          const { doc, deleteDoc } = await import('firebase/firestore');
          await deleteDoc(doc(db, 'products', productId));
          const cache = (window as any).__adminProductCache;
          if (cache) delete cache[productId];
          const homeState = (window as any).__homeProductsState;
          if (homeState?.allProducts) {
            homeState.allProducts = homeState.allProducts.filter((item: any) => item.id !== productId);
          }
          const rerenderProducts = (window as any).applyProductFilters;
          if (typeof rerenderProducts === 'function') {
            rerenderProducts(false);
          } else {
            const card = buttonEl?.closest('.product-card');
            if (card) card.remove();
          }
          (window as any).showBeautifulAlert('ลบสินค้าเรียบร้อยแล้ว', 'success', 'ลบสำเร็จ');
        } catch (e) {
          console.error('Admin delete failed:', e);
          (window as any).showBeautifulAlert('เกิดข้อผิดพลาดในการลบสินค้า', 'error', 'ลบไม่สำเร็จ');
        }
      };
    }

    const initApp = () => {
      let PRODUCT_PRICE_MIN = 0;
      let PRODUCT_PRICE_MAX = 2000;
      const PRODUCTS_PER_PAGE = 12;

      const productState = (window as any).__homeProductsState || {
        allProducts: [],
        filters: {
          type: 'all',
          minPrice: PRODUCT_PRICE_MIN,
          maxPrice: PRODUCT_PRICE_MAX,
          shipping: [] as string[],
          colorTones: [] as string[],
          sort: 'likes',
        },
        ui: {
          filterOpen: false
        },
        currentPage: 1,
        filteredTotal: 0,
      };
      (window as any).__homeProductsState = productState;
      if (!productState.ui) {
        productState.ui = { filterOpen: false };
      }
      if (!productState.currentPage) productState.currentPage = 1;

      const urlParams = new URLSearchParams(window.location.search);
      const urlFilter = (urlParams.get('filter') || urlParams.get('sort') || '').toLowerCase();
      const isReadyLink = urlFilter === 'ready' || urlParams.get('ready') === 'true' || urlParams.get('ready') === '1';
      if (isReadyLink) {
        productState.filters.sort = 'ready';
        productState.filters.type = 'all';
        productState.currentPage = 1;
      }

      const SHIPPING_FILTER_KEYS = ['ready', ...DELIVERY_FILTER_KEYS];

      const normalizeShippingFilters = () => {
        const shipping = productState.filters.shipping;
        if (Array.isArray(shipping)) {
          productState.filters.shipping = shipping.filter((key: string) => SHIPPING_FILTER_KEYS.includes(key));
          return;
        }
        productState.filters.shipping = shipping && shipping !== 'all' && SHIPPING_FILTER_KEYS.includes(shipping)
          ? [shipping]
          : [];
      };

      const toggleShippingFilter = (key: string) => {
        normalizeShippingFilters();
        const selected = productState.filters.shipping as string[];
        const index = selected.indexOf(key);
        if (index >= 0) {
          selected.splice(index, 1);
        } else {
          selected.push(key);
        }
      };

      const isFilterActive = (filterType: string) => {
        normalizeShippingFilters();
        const selectedShipping = productState.filters.shipping as string[];
        if (filterType === 'all') return selectedShipping.length === 0;
        if (filterType === 'latest') return productState.filters.sort === 'latest';
        if (filterType === 'likes') return productState.filters.sort === 'likes';
        return selectedShipping.includes(filterType);
      };

      normalizeShippingFilters();
      if ('combined' in productState.filters) {
        delete productState.filters.combined;
      }

      const scrollToProductsSection = () => {
        const section = document.getElementById('products');
        if (!section) return;
        const yOffset = -80;
        const y = section.getBoundingClientRect().top + window.scrollY + yOffset;
        window.scrollTo({ top: y, behavior: 'smooth' });
      };

      const getProductCreatedAtMs = (product: any) => {
        if (typeof product?.createdAt?.toMillis === 'function') return product.createdAt.toMillis();
        if (typeof product?.createdAt?.seconds === 'number') return product.createdAt.seconds * 1000;
        return 0;
      };

      const isReferenceProduct = (product: any) => {
        if (!product) return false;
        if (product.id === 'UkaRyv67YDnCfTkud7EE') {
          return true;
        }
        if (product.isReference === true || product.reference === true || product.hideFromHome === true) {
          return true;
        }
        const type = String(product.type || product.productType || '').toLowerCase();
        if (type === 'design_flower' || type === 'reference') {
          return true;
        }
        const category = String(product.category || '').toLowerCase();
        if (category === 'reference' || category === 'design_flower') {
          return true;
        }
        const name = String(product.name || '').toLowerCase();
        const desc = String(product.description || '').toLowerCase();
        if (name.includes('reference') || desc.includes('reference')) {
          return true;
        }
        return false;
      };

      const getProductTypeKey = (product: any) => {
        const name = String(product?.name || '').toLowerCase();
        const description = String(product?.description || '').toLowerCase();
        const isMoneyBouquet = product.type === 'Money_Bouquet'
          || product.productType === 'Money_Bouquet'
          || product.category === 'money_bouquet'
          || name.includes('ธนบัตร')
          || description.includes('ธนบัตร');
        if (isMoneyBouquet) return 'money_bouquet';

        const isVelvet = product.type === 'velvet_flower'
          || name.includes('กำมะหยี่')
          || description.includes('กำมะหยี่');
        if (isVelvet) return 'velvet';

        const isGlitter = product.type === 'glitter_rose'
          || name.includes('กลิตเตอร์')
          || description.includes('กลิตเตอร์');
        if (isGlitter) return 'glitter';

        const isArtificial = product.type === 'artificial_flowers'
          || product.type === 'artificial_flower'
          || product.Artificial_flowers === true
          || name.includes('ดอกไม้ประดิษฐ์')
          || description.includes('ดอกไม้ประดิษฐ์')
          || name.includes('ประดิษฐ์')
          || description.includes('ประดิษฐ์');
        if (isArtificial) return 'artificial';

        return 'glitter';
      };

      const getShippingFilterKey = (product: any) => {
        const hasReadyStock = Boolean(product.readyToShip) && Number(product.stockQuantity || 0) > 0;
        if (hasReadyStock) return 'ready';
        const badgeText = String(product.badge || '');
        if (badgeText.includes('1 ชั่วโมง')) return '1h';
        if (badgeText.includes('2 ชั่วโมง')) return '2h';
        if (badgeText.includes('3 ชั่วโมง')) return '3h';
        if (badgeText.includes('4 ชั่วโมง')) return '4h';
        if (badgeText.includes('1 วัน')) return '1d';
        if (badgeText.includes('4 วัน')) return '4d';
        return 'other';
      };

      const formatPriceLabel = (value: number) => `${Number(value || 0).toLocaleString('th-TH')} บาท`;

      const getActiveFilterCount = () => {
        normalizeShippingFilters();
        let count = 0;
        if (productState.filters.type !== 'all') count++;
        if (productState.filters.minPrice !== PRODUCT_PRICE_MIN || productState.filters.maxPrice !== PRODUCT_PRICE_MAX) count++;
        if ((productState.filters.shipping as string[]).length > 0) count++;
        if (productState.filters.sort !== 'latest') count++;
        return count;
      };

      const updatePriceSliderVisual = () => {
        const highlight = document.getElementById('product-price-track') as HTMLElement | null;
        if (!highlight) return;
        const minPercent = ((productState.filters.minPrice - PRODUCT_PRICE_MIN) / (PRODUCT_PRICE_MAX - PRODUCT_PRICE_MIN)) * 100;
        const maxPercent = ((productState.filters.maxPrice - PRODUCT_PRICE_MIN) / (PRODUCT_PRICE_MAX - PRODUCT_PRICE_MIN)) * 100;
        highlight.style.left = `${Math.max(0, minPercent)}%`;
        highlight.style.right = `${Math.max(0, 100 - maxPercent)}%`;
      };

      const syncProductFilterUI = (visibleCount: number) => {
        const minValue = document.getElementById('price-min-value');
        const maxValue = document.getElementById('price-max-value');
        const minRange = document.getElementById('product-price-min') as HTMLInputElement | null;
        const maxRange = document.getElementById('product-price-max') as HTMLInputElement | null;
        const resultCount = document.getElementById('product-results-count');
        const activeFilterText = document.getElementById('product-active-filter-text');
        const toggleButton = document.getElementById('product-filter-toggle');
        const filterShell = document.getElementById('product-filter-shell');
        const filterPanel = document.getElementById('product-filter-panel');

        if (minValue) minValue.textContent = formatPriceLabel(productState.filters.minPrice);
        if (maxValue) maxValue.textContent = formatPriceLabel(productState.filters.maxPrice);
        if (minRange) {
          minRange.min = String(PRODUCT_PRICE_MIN);
          minRange.max = String(PRODUCT_PRICE_MAX);
          minRange.value = String(productState.filters.minPrice);
        }
        if (maxRange) {
          maxRange.min = String(PRODUCT_PRICE_MIN);
          maxRange.max = String(PRODUCT_PRICE_MAX);
          maxRange.value = String(productState.filters.maxPrice);
        }

        document.querySelectorAll('[data-filter-type]').forEach((element: any) => {
          const isActive = isFilterActive(element.dataset.filterType);
          
          // Handle checkbox inputs
          if (element.tagName === 'INPUT' && element.type === 'checkbox') {
            element.checked = isActive;
          } 
          // Handle button elements (for backward compatibility)
          else {
            element.classList.toggle('active', isActive);
          }
        });

        if (resultCount) {
          const total = productState.allProducts.length;
          resultCount.textContent = total > 0
            ? `แสดง ${visibleCount.toLocaleString('th-TH')} จาก ${total.toLocaleString('th-TH')} ช่อ`
            : 'กำลังโหลดสินค้า...';
        }

        if (activeFilterText) {
          const shippingMap: Record<string, string> = {
            all: 'ทุกสถานะ',
            ready: 'ช่อพร้อมส่ง',
            '1h': 'ส่งใน 1 ชั่วโมง',
            '2h': 'ส่งใน 2 ชั่วโมง',
            '3h': 'ส่งใน 3 ชั่วโมง',
            '4h': 'ส่งใน 4 ชั่วโมง',
            '1d': 'ส่งใน 1 วัน',
            '4d': 'ส่งใน 4 วัน',
          };
          const typeMap: Record<string, string> = {
            all: 'สินค้าทั้งหมด',
            glitter: 'กุหลาบกลิตเตอร์',
            velvet: 'ดอกไม้ลวดกำมะหยี่',
            artificial: 'ดอกไม้ประดิษฐ์'
          };
          const sortMap: Record<string, string> = {
            likes: 'ยอดนิยม',
            ready: 'ช่อพร้อมส่ง',
            latest: 'ล่าสุด'
          };
          const sortLabel = `เรียงตาม${sortMap[productState.filters.sort] || 'ยอดนิยม'}`;
          const selectedShipping = productState.filters.shipping as string[];
          const shippingLabel = selectedShipping.length === 0
            ? 'ทุกสถานะ'
            : selectedShipping.map((key) => shippingMap[key] || key).join(', ');
          const summaryText = `${typeMap[productState.filters.type] || 'สินค้าทั้งหมด'} • ${formatPriceLabel(productState.filters.minPrice)} - ${formatPriceLabel(productState.filters.maxPrice)} • ${shippingLabel} • ${sortLabel}`;
          activeFilterText.textContent = summaryText;

          const sortMap2: Record<string, string> = { likes: 'ยอดนิยม', ready: 'ช่อพร้อมส่ง', latest: 'ล่าสุด' };
          const currentSort = productState.filters.sort || 'likes';
          const labelEl = document.getElementById('product-sort-label');
          if (labelEl) labelEl.textContent = sortMap2[currentSort] || 'ยอดนิยม';
          document.querySelectorAll('.product-sort-option').forEach((opt: any) => {
            const isActive = opt.getAttribute('data-sort-value') === currentSort;
            opt.classList.toggle('active', isActive);
            opt.setAttribute('aria-selected', String(isActive));
          });

          if (toggleButton) {
            const activeCount = getActiveFilterCount();
            const toggleText = activeCount > 0
              ? `ตัวกรองสินค้า, ใช้งานอยู่ ${activeCount} ตัวกรอง, แสดง ${visibleCount.toLocaleString('th-TH')} ช่อ`
              : `ตัวกรองสินค้า, สินค้าทั้งหมด, แสดง ${visibleCount.toLocaleString('th-TH')} ช่อ`;
            toggleButton.setAttribute('title', summaryText);
            toggleButton.setAttribute('aria-label', toggleText);
          }
        }

        if (toggleButton) {
          toggleButton.setAttribute('aria-expanded', String(Boolean(productState.ui?.filterOpen)));
        }
        if (filterPanel) {
          filterPanel.setAttribute('aria-hidden', String(!Boolean(productState.ui?.filterOpen)));
        }
        if (filterShell) {
          filterShell.classList.toggle('expanded', Boolean(productState.ui?.filterOpen));
        }

        updatePriceSliderVisual();
      };

      (window as any).toggleProductFilters = function (forceState?: boolean) {
        const nextState = typeof forceState === 'boolean' ? forceState : !Boolean(productState.ui?.filterOpen);
        productState.ui.filterOpen = nextState;
        syncProductFilterUI(productState.allProducts.length || 0);
      };

      // ===== Custom Sort Dropdown =====
      (window as any).toggleSortDropdown = function () {
        const box = document.getElementById('product-sort-box');
        const trigger = document.getElementById('product-sort-trigger');
        const dropdown = document.getElementById('product-sort-dropdown');
        if (!box || !dropdown || !trigger) return;
        const isOpen = box.classList.contains('open');
        if (isOpen) {
          box.classList.remove('open');
          trigger.setAttribute('aria-expanded', 'false');
        } else {
          box.classList.add('open');
          trigger.setAttribute('aria-expanded', 'true');
        }
      };

      (window as any).selectSortOption = function (value: string, label: string, el: HTMLElement) {
        const labelEl = document.getElementById('product-sort-label');
        if (labelEl) labelEl.textContent = label;
        document.querySelectorAll('.product-sort-option').forEach((opt: any) => {
          opt.classList.remove('active');
          opt.setAttribute('aria-selected', 'false');
        });
        el.classList.add('active');
        el.setAttribute('aria-selected', 'true');
        const box = document.getElementById('product-sort-box');
        const trigger = document.getElementById('product-sort-trigger');
        if (box) box.classList.remove('open');
        if (trigger) trigger.setAttribute('aria-expanded', 'false');
        (window as any).setProductSort(value);
      };

      document.addEventListener('click', (e: Event) => {
        const box = document.getElementById('product-sort-box');
        if (box && !box.contains(e.target as Node)) {
          box.classList.remove('open');
          const trigger = document.getElementById('product-sort-trigger');
          if (trigger) trigger.setAttribute('aria-expanded', 'false');
        }
      });


      // ===== Slideshow =====
      let currentSlide = 0;
      const slidesEl = document.getElementById('slides');
      const dots = document.querySelectorAll('.dot');
      const totalSlides = document.querySelectorAll('.slide').length;

      function updateSlide() {
        if (slidesEl) slidesEl.style.transform = `translateX(-${currentSlide * 100}%)`;
        dots.forEach((d, i) => d.classList.toggle('active', i === currentSlide));
      }
      function moveSlide(dir: number) {
        currentSlide = (currentSlide + dir + totalSlides) % totalSlides;
        updateSlide();
      }
      function goSlide(n: number) {
        currentSlide = n;
        updateSlide();
      }
      (window as any).moveSlide = moveSlide;
      (window as any).goSlide = goSlide;

      const slideshowInterval = setInterval(() => moveSlide(1), 10000);

      // Touch swipe on banner
      const bannerEl = document.querySelector('.banner-container');
      if (bannerEl) {
        let tsX = 0;
        bannerEl.addEventListener('touchstart', (e: any) => { tsX = e.touches[0].clientX; }, { passive: true });
        bannerEl.addEventListener('touchend', (e: any) => {
          const dx = e.changedTouches[0].clientX - tsX;
          if (Math.abs(dx) > 40) moveSlide(dx < 0 ? 1 : -1);
        }, { passive: true });
      }

      // ===== Cart & Wishlist UI Update =====
      const CART_KEY = 'bear_flower_cart';
      const WISHLIST_KEY = 'bear_flower_wishlist';

      const updateCartUI = () => {
        try {
          const cart = JSON.parse(localStorage.getItem(CART_KEY) || '[]');
          const count = cart.reduce((acc: number, item: any) => acc + (item.qty || 1), 0);
          const cartEl = document.getElementById('cart-count');
          if (cartEl) {
            cartEl.textContent = String(count);
            (cartEl as HTMLElement).style.display = count > 0 ? 'flex' : 'none';
          }
        } catch (e) { }
      };

      const updateWishlistBadge = () => {
        try {
          const list = JSON.parse(localStorage.getItem(WISHLIST_KEY) || '[]');
          const badge = document.getElementById('tab-wishlist-badge');
          if (badge) {
            badge.textContent = list.length;
            badge.style.display = list.length > 0 ? 'flex' : 'none';
          }
        } catch (e) { }
      };

      const initializeWishlistHearts = () => {
        try {
          const wishlist = JSON.parse(localStorage.getItem(WISHLIST_KEY) || '[]');
          document.querySelectorAll('.product-wishlist').forEach((btn: any) => {
            const card = btn.closest('.product-card');
            const id = card ? card.getAttribute('data-product-id') : '';
            const exists = wishlist.some((i: any) => i.id === id);

            if (exists) {
              btn.querySelector('path')?.setAttribute('fill', '#e05c7a');
              btn.style.color = '#e05c7a';
              btn.style.borderColor = '#e05c7a';
            } else {
              btn.querySelector('path')?.setAttribute('fill', 'none');
              btn.style.color = '';
              btn.style.borderColor = '';
            }
          });
        } catch (e) { }
      };

      const setupRowReveal = (container: HTMLElement | null, cardSelector: string, staggerMs = 70) => {
        if (!container || !('IntersectionObserver' in window)) return;

        requestAnimationFrame(() => {
          const cards = Array.from(container.querySelectorAll(cardSelector)) as HTMLElement[];
          if (!cards.length) return;

          // Group cards into rows by offsetTop
          const rowMap = new Map<number, HTMLElement[]>();
          cards.forEach((card) => {
            if (card.classList.contains('revealed')) return;
            const top = card.offsetTop;
            let matchedKey: number | null = null;
            for (const key of rowMap.keys()) {
              if (Math.abs(top - key) <= 12) {
                matchedKey = key;
                break;
              }
            }
            if (matchedKey !== null) {
              rowMap.get(matchedKey)!.push(card);
            } else {
              rowMap.set(top, [card]);
            }
          });

          const rows = Array.from(rowMap.values());
          if (!rows.length) return;

          const rowObserver = new IntersectionObserver(
            (entries) => {
              entries.forEach((entry) => {
                if (!entry.isIntersecting) return;
                const target = entry.target as HTMLElement;
                const rowIdx = parseInt(target.getAttribute('data-row-idx') || '-1', 10);
                if (rowIdx >= 0 && rows[rowIdx]) {
                  const rowCards = rows[rowIdx];
                  rowCards.forEach((c, idx) => {
                    setTimeout(() => {
                      c.classList.add('revealed');
                    }, idx * staggerMs);
                    rowObserver.unobserve(c);
                  });
                } else {
                  target.classList.add('revealed');
                  rowObserver.unobserve(target);
                }
              });
            },
            { threshold: 0.18, rootMargin: '0px 0px -80px 0px' }
          );

          rows.forEach((rowCards, rowIdx) => {
            rowCards.forEach((card) => {
              card.setAttribute('data-row-idx', String(rowIdx));
              rowObserver.observe(card);
            });
          });
        });
      };

      const renderProductCards = (products: any[]) => {
        const grid = document.getElementById('main-product-grid');
        if (!grid) return;

        grid.innerHTML = '';

        if (!products || products.length === 0) {
          grid.innerHTML = `
            <div class="product-empty-state">
              <div class="product-empty-icon">Bloom</div>
              <h3>ยังไม่เจอช่อที่ตรงกับตัวกรองนี้</h3>
              <p>ลองขยับช่วงราคา หรือเปลี่ยนตัวกรองการจัดส่งและยอดถูกใจดูนะคะ</p>
            </div>
          `;
          return;
        }

        let wishlist = [];
        try {
          wishlist = JSON.parse(localStorage.getItem(WISHLIST_KEY) || '[]');
        } catch (e) { }

        const adminCache = (window as any).__adminProductCache || {};
        (window as any).__adminProductCache = adminCache;

        products.forEach((p: any, idx: number) => {
          const cleanIdForHearts = p.id;
          const existsInWishlist = wishlist.some((item: any) => item.id === cleanIdForHearts);
          const currentLikes = Math.max(0, Number(p.likes || p._likesValue || 0));
          const priceValue = Number(p.price || p._priceValue || 0);
          const productType = p._productType || getProductTypeKey(p);

          const card = document.createElement('article');
          card.className = 'product-card';
          card.setAttribute('data-reveal', 'fade-up');
          card.setAttribute('data-product-id', p.id);
          card.setAttribute('data-product-type', productType);
          adminCache[p.id] = p;

          const isVelvet = productType === 'velvet';
          const isArtificial = p.type === 'artificial_flowers'
            || p.type === 'artificial_flower'
            || p.Artificial_flowers === true;
          const isMoneyBouquet = p.type === 'Money_Bouquet'
            || p.productType === 'Money_Bouquet'
            || p.category === 'money_bouquet'
            || String(p.name || '').includes('ธนบัตร')
            || String(p.description || '').includes('ธนบัตร');
          const targetUrl = isMoneyBouquet ? '/money_bouquet?preset=' + p.id : (isArtificial ? '/artificial_flowers?preset=' + p.id : (isVelvet ? '/velvet_wire?preset=' + p.id : '/glitter_rose?preset=' + p.id));
          const isReadyToShip = Boolean(p.readyToShip);
          const stockQuantity = Number(p.stockQuantity || 0);
          const hasReadyStock = isReadyToShip && stockQuantity > 0;
          const isSoldOut = hasReadyStock
            ? false
            : Boolean(p.soldOut) || (isReadyToShip && stockQuantity <= 0) || (!isReadyToShip && p.badge === 'หมดชั่วคราว');
          const readyStockLabel = stockQuantity > 0 ? `พร้อมส่ง ${stockQuantity.toLocaleString('th-TH')} ชิ้น` : 'พร้อมส่ง';
          const badgeText = hasReadyStock ? readyStockLabel : (isSoldOut ? 'หมดชั่วคราว' : (p.badge || 'แนะนำ'));
          const badgeClass = 'product-badge' + (isSoldOut ? ' product-badge-soldout' : (badgeText.includes('พร้อมส่ง') ? ' product-badge-ready' : ''));
          const productNav = `window.location.href='${targetUrl}'`;

          const isImmediate = idx < 6;
          const placeholderSrc = 'data:image/gif;base64,R0lGODlhAQABAIAAAAAAAP///yH5BAEAAAAALAAAAAABAAEAAAIBRAA7';
          const imgSrc = isImmediate ? (p.coverImage || placeholderSrc) : placeholderSrc;
          const lazyAttr = (!isImmediate && p.coverImage) ? `data-lazy-src="${p.coverImage}"` : '';

          card.innerHTML = `
            <div class="product-image-wrap" ${isSoldOut ? '' : `onclick="${productNav}"`} style="cursor:${isSoldOut ? 'default' : 'pointer'}; position:relative; overflow:hidden;">
              ${p.coverImage
              ? `<img src="${imgSrc}" ${lazyAttr} alt="${p.name}" class="product-image" loading="${idx < 2 ? 'eager' : 'lazy'}" decoding="async" style="width:100%; height:100%; object-fit:cover; position:absolute; top:0; left:0; border-radius:inherit;" />`
              : `<div class="product-placeholder">🌹</div>`
            }
              <span class="${badgeClass}">${badgeText}</span>
              ${p.isRecommended ? `<span class="product-rec-pill">★ แนะนำ</span>` : ''}
              <button class="product-wishlist" aria-label="บันทึก" style="z-index: 10; display: flex; align-items: center; justify-content: center; gap: 4px; padding: 4px 8px; border-radius: 20px; width: auto; height: 30px; ${existsInWishlist ? 'color:#e05c7a; border-color:#e05c7a;' : ''}">
                <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
                  <path d="M21 8.25c0-2.485-2.099-4.5-4.688-4.5-1.935 0-3.597 1.126-4.312 2.733-.715-1.607-2.377-2.733-4.313-2.733C5.1 3.75 3 5.765 3 8.25c0 7.22 9 12 9 12s9-4.78 9-12Z" ${existsInWishlist ? 'fill="#e05c7a"' : ''} stroke-linejoin="round" />
                </svg>
                <span class="likes-count" style="font-size: 0.72rem; font-weight: 700; font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif; line-height: 1;">${currentLikes}</span>
              </button>
            </div>
            <div class="product-info">
              <div class="product-name" ${isSoldOut ? '' : `onclick="${productNav}"`} style="cursor:${isSoldOut ? 'default' : 'pointer'};">${p.name}</div>
              <div class="product-desc" ${isSoldOut ? '' : `onclick="${productNav}"`} style="cursor:${isSoldOut ? 'default' : 'pointer'};">${p.description}</div>
              <div class="product-footer">
                <div class="product-price">${priceValue.toLocaleString('th-TH')} <span>บาท</span></div>
                <button class="add-cart-btn ${isSoldOut ? 'disabled' : ''}" ${isSoldOut ? 'disabled' : `onclick="${productNav}"`} aria-label="${isSoldOut ? 'สินค้าหมดชั่วคราว' : 'เพิ่มในตะกร้า'}">
                  <svg width="18" height="18" viewBox="0 0 24 24" fill="none">
                    <g stroke="white" stroke-width="2">
                      <path stroke-linejoin="round"
                        d="M2.31 11.243A1 1 0 0 1 3.28 10h17.44a1 1 0 0 1 .97 1.242l-1.811 7.243A2 2 0 0 1 17.939 20H6.061a2 2 0 0 1-1.94-1.515z" />
                      <path stroke-linecap="round" d="M9 14v2m6-2v2m-9-6l4-6m8 6l-4-6" />
                    </g>
                  </svg>
                </button>
              </div>
            </div>
          `;

          const wishlistBtn = card.querySelector('.product-wishlist') as HTMLElement;
          if (wishlistBtn) {
            wishlistBtn.onclick = function (this: any, e: any) {
              e.stopPropagation();
              const id = cleanIdForHearts;
              const name = p.name;

              let currentWishlist = [];
              try {
                currentWishlist = JSON.parse(localStorage.getItem(WISHLIST_KEY) || '[]');
              } catch (err) { }

              const exists = currentWishlist.find((i: any) => i.id === id);
              const countSpan = this.querySelector('.likes-count');
              const currentValue = Math.max(0, parseInt(countSpan?.textContent || '0', 10));
              let diff = 0;

              if (exists) {
                currentWishlist = currentWishlist.filter((i: any) => i.id !== id);
                this.querySelector('path')?.setAttribute('fill', 'none');
                this.style.color = '';
                this.style.borderColor = '';
                if (countSpan) countSpan.textContent = String(Math.max(0, currentValue - 1));
                diff = -1;
              } else {
                currentWishlist.push({ id, name, price: priceValue });
                this.querySelector('path')?.setAttribute('fill', '#e05c7a');
                this.style.color = '#e05c7a';
                this.style.borderColor = '#e05c7a';
                if (countSpan) countSpan.textContent = String(currentValue + 1);
                diff = 1;
              }

              localStorage.setItem(WISHLIST_KEY, JSON.stringify(currentWishlist));
              updateWishlistBadge();
              syncUserLikedItems(currentWishlist);

              const productIndex = productState.allProducts.findIndex((item: any) => item.id === id);
              if (productIndex >= 0) {
                const nextLikes = Math.max(0, Number(productState.allProducts[productIndex].likes || 0) + diff);
                productState.allProducts[productIndex].likes = nextLikes;
                productState.allProducts[productIndex]._likesValue = nextLikes;
                adminCache[id] = productState.allProducts[productIndex];
                if (productState.filters.sort === 'likes') {
                  applyProductFilters(false);
                }
              }

              (async () => {
                try {
                  const { db } = await import('@/lib/firebase');
                  const { doc, updateDoc, increment } = await import('firebase/firestore');
                  const productRef = doc(db, 'products', p.id);
                  await updateDoc(productRef, {
                    likes: increment(diff)
                  });
                } catch (err) {
                  console.error("Failed to update Firestore likes:", err);
                }
              })();
            };
          }

          grid.appendChild(card);
        });

        if (typeof window !== 'undefined' && 'IntersectionObserver' in window) {
          const lazyImages = grid.querySelectorAll('img[data-lazy-src]');
          const imageObserver = new IntersectionObserver((entries, observer) => {
            entries.forEach((entry) => {
              if (entry.isIntersecting) {
                const img = entry.target as HTMLImageElement;
                const realSrc = img.getAttribute('data-lazy-src');
                if (realSrc) {
                  img.src = realSrc;
                  img.removeAttribute('data-lazy-src');
                }
                observer.unobserve(img);
              }
            });
          }, { rootMargin: '350px 0px' });
          lazyImages.forEach((img) => imageObserver.observe(img));
        }

        initializeWishlistHearts();

        // Row-by-row reveal for product cards
        setupRowReveal(grid, '.product-card[data-reveal]', 90);
      };

      const renderPagination = (totalItems: number, currentPage: number) => {
        const container = document.getElementById('product-pagination');
        if (!container) return;
        const totalPages = Math.ceil(totalItems / PRODUCTS_PER_PAGE);
        if (totalPages <= 1) {
          container.innerHTML = '';
          return;
        }
        const maxButtons = 5;
        let startPage = Math.max(1, currentPage - Math.floor(maxButtons / 2));
        let endPage = Math.min(totalPages, startPage + maxButtons - 1);
        if (endPage - startPage < maxButtons - 1) {
          startPage = Math.max(1, endPage - maxButtons + 1);
        }
        let html = '';
        html += `<button class="page-btn page-nav${currentPage === 1 ? ' disabled' : ''}" onclick="goToPage(${currentPage - 1})" aria-label="หน้าก่อนหน้า" ${currentPage === 1 ? 'disabled' : ''}>
          <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><polyline points="15 18 9 12 15 6"></polyline></svg>
        </button>`;
        if (startPage > 1) {
          html += `<button class="page-btn" onclick="goToPage(1)">1</button>`;
          if (startPage > 2) html += `<span class="page-ellipsis">…</span>`;
        }
        for (let p = startPage; p <= endPage; p++) {
          html += `<button class="page-btn${p === currentPage ? ' active' : ''}" onclick="goToPage(${p})" aria-current="${p === currentPage ? 'page' : 'false'}">${p}</button>`;
        }
        if (endPage < totalPages) {
          if (endPage < totalPages - 1) html += `<span class="page-ellipsis">…</span>`;
          html += `<button class="page-btn" onclick="goToPage(${totalPages})">${totalPages}</button>`;
        }
        html += `<button class="page-btn page-nav${currentPage === totalPages ? ' disabled' : ''}" onclick="goToPage(${currentPage + 1})" aria-label="หน้าถัดไป" ${currentPage === totalPages ? 'disabled' : ''}>
          <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><polyline points="9 18 15 12 9 6"></polyline></svg>
        </button>`;
        container.innerHTML = html;
      };

      (window as any).goToPage = function (page: number) {
        const total = productState.filteredTotal || 0;
        const totalPages = Math.ceil(total / PRODUCTS_PER_PAGE);
        if (page < 1 || page > totalPages) return;
        productState.currentPage = page;
        applyProductFilters(false, false);
        scrollToProductsSection();
      };

      const applyProductFilters = (shouldScroll: boolean = false, resetPage: boolean = true) => {
        if (shouldScroll) scrollToProductsSection();
        if (resetPage) productState.currentPage = 1;

        const filteredProducts = productState.allProducts
          .filter((product: any) => {
            if (isReferenceProduct(product)) return false;
            const priceValue = Number(product._priceValue ?? product.price ?? 0);
            const productType = product._productType || getProductTypeKey(product);
            const shippingKey = product._shippingKey || getShippingFilterKey(product);

            const matchType = productState.filters.type === 'all'
              || productType === productState.filters.type
              || (productState.filters.type === 'artificial' && isArtificialProduct(product));
            const matchPrice = priceValue >= productState.filters.minPrice && priceValue <= productState.filters.maxPrice;
            const selectedShipping = productState.filters.shipping as string[];
            const matchShipping = selectedShipping.length === 0 || selectedShipping.includes(shippingKey);
            
            // Color tone filter
            const selectedTones = productState.filters.colorTones as string[];
            const matchColorTone = selectedTones.length === 0 || selectedTones.some((toneKey: string) => {
              const [category, tone] = toneKey.split(':');
              
              // First, check if product has flowerTones or paperTones arrays saved in Firestore
              if (category === 'flower' && Array.isArray(product.flowerTones)) {
                return product.flowerTones.includes(tone);
              }
              
              if (category === 'paper' && Array.isArray(product.paperTones)) {
                return product.paperTones.includes(tone);
              }
              
              // Fallback: search in description/name for older products without tone fields
              const desc = String(product.description || '').toLowerCase();
              const name = String(product.name || '').toLowerCase();
              
              if (category === 'flower') {
                // Match: โทนสี[สี], ดอก[สี], [สี] (in description/name)
                const toneText = `โทนสี${tone.toLowerCase()}`;
                const flowerText = `ดอก${tone.toLowerCase()}`;
                return desc.includes(toneText) || name.includes(toneText) || 
                       desc.includes(flowerText) || name.includes(flowerText) ||
                       desc.includes(tone.toLowerCase()) || name.includes(tone.toLowerCase());
              } else if (category === 'paper') {
                // Match: กระดาษ[สี], ห่อ[สี], [สี] (in context of paper)
                const paperText = `กระดาษ${tone.toLowerCase()}`;
                const wrapText = `ห่อ${tone.toLowerCase()}`;
                return desc.includes(paperText) || name.includes(paperText) ||
                       desc.includes(wrapText) || name.includes(wrapText);
              }
              return false;
            });

            const isReadyToShip = Boolean(product.readyToShip);
            const stockQuantity = Number(product.stockQuantity || 0);
            const hasReadyStock = isReadyToShip && stockQuantity > 0;
            const isSoldOut = hasReadyStock
              ? false
              : Boolean(product.soldOut) || (isReadyToShip && stockQuantity <= 0) || (!isReadyToShip && product.badge === 'หมดชั่วคราว');
            const matchReadyFilter = productState.filters.sort !== 'ready'
              || hasReadyStock
              || (!isSoldOut && String(product.badge || '').includes('พร้อมส่ง'));

            return matchType && matchPrice && matchShipping && matchColorTone && matchReadyFilter;
          })
          .sort((a: any, b: any) => {
            const recA = a.isRecommended ? 1 : 0;
            const recB = b.isRecommended ? 1 : 0;
            if (recA !== recB) return recB - recA;

            if (productState.filters.sort === 'likes') {
              const likesDiff = Number(b._likesValue ?? b.likes ?? 0) - Number(a._likesValue ?? a.likes ?? 0);
              if (likesDiff !== 0) return likesDiff;
            } else if (productState.filters.sort === 'ready') {
              const readyA = (Boolean(a.readyToShip) && Number(a.stockQuantity || 0) > 0) ? 1 : 0;
              const readyB = (Boolean(b.readyToShip) && Number(b.stockQuantity || 0) > 0) ? 1 : 0;
              if (readyA !== readyB) return readyB - readyA;
            }

            const createdAtDiff = Number(b._createdAtMs ?? 0) - Number(a._createdAtMs ?? 0);
            if (createdAtDiff !== 0) return createdAtDiff;

            return Number(a._originalIndex ?? 0) - Number(b._originalIndex ?? 0);
          });

        productState.filteredTotal = filteredProducts.length;
        const page = productState.currentPage || 1;
        const start = (page - 1) * PRODUCTS_PER_PAGE;
        const pageProducts = filteredProducts.slice(start, start + PRODUCTS_PER_PAGE);

        requestAnimationFrame(() => {
          renderProductCards(pageProducts);
          syncProductFilterUI(filteredProducts.length);
          renderPagination(filteredProducts.length, page);
        });
      };

      (window as any).applyProductFilters = applyProductFilters;
      const isArtificialProduct = (product: any) => {
        const productType = product._productType || getProductTypeKey(product);
        if (productType === 'money_bouquet') return false;
        if (productType === 'artificial') return true;
        const name = String(product?.name || '').toLowerCase();
        const description = String(product?.description || '').toLowerCase();
        return name.includes('ดอกไม้ประดิษฐ์')
          || description.includes('ดอกไม้ประดิษฐ์')
          || name.includes('ประดิษฐ์')
          || description.includes('ประดิษฐ์');
      };

      (window as any).filterProducts = function (type: string) {
        const valid = ['velvet', 'glitter', 'artificial', 'money_bouquet'];
        if (!valid.includes(type)) {
          productState.filters.type = 'all';
        } else {
          // Toggle: if already filtering this type, reset to 'all'
          productState.filters.type = productState.filters.type === type ? 'all' : type;
        }
        applyProductFilters(true);
      };
      (window as any).updateProductPriceFilter = function (bound: string, rawValue: string) {
        const nextValue = Math.max(PRODUCT_PRICE_MIN, Math.min(PRODUCT_PRICE_MAX, Number(rawValue || PRODUCT_PRICE_MIN)));
        if (bound === 'min') {
          productState.filters.minPrice = Math.min(nextValue, productState.filters.maxPrice);
        } else {
          productState.filters.maxPrice = Math.max(nextValue, productState.filters.minPrice);
        }
        applyProductFilters(false);
      };
      (window as any).setProductSort = function (sortKey: string) {
        productState.filters.sort = ['likes', 'ready', 'latest'].includes(sortKey) ? sortKey : 'likes';
        applyProductFilters(false);
      };
      (window as any).setShippingFilter = function (shippingKey: string) {
        if (shippingKey === 'all') {
          productState.filters.shipping = [];
        } else if (SHIPPING_FILTER_KEYS.includes(shippingKey)) {
          toggleShippingFilter(shippingKey);
        }
        applyProductFilters(false);
      };
      (window as any).setCombinedFilter = function (filterType: string) {
        if (filterType === 'all') {
          productState.filters.shipping = [];
          productState.filters.sort = 'latest';
          applyProductFilters(false);
          return;
        }

        if (filterType === 'latest') {
          productState.filters.sort = 'latest';
          applyProductFilters(false);
          return;
        }

        if (filterType === 'likes' || filterType === 'ready' || filterType === 'latest') {
          productState.filters.sort = filterType;
          applyProductFilters(false);
          return;
        }

        if (SHIPPING_FILTER_KEYS.includes(filterType)) {
          toggleShippingFilter(filterType);
          applyProductFilters(false);
        }
      };
      
      (window as any).toggleDeliveryFilter = function (filterType: string, checked: boolean) {
        if (checked) {
          const currentShipping = productState.filters.shipping as string[];
          if (!currentShipping.includes(filterType)) {
            productState.filters.shipping = [...currentShipping, filterType];
          }
        } else {
          const currentShipping = productState.filters.shipping as string[];
          productState.filters.shipping = currentShipping.filter((k: string) => k !== filterType);
        }
        applyProductFilters(false);
      };
      
      (window as any).toggleColorToneFilter = function (colorTone: string, category: string) {
        const key = `${category}:${colorTone}`;
        const currentTones = productState.filters.colorTones as string[];
        
        if (currentTones.includes(key)) {
          productState.filters.colorTones = currentTones.filter((c: string) => c !== key);
        } else {
          productState.filters.colorTones = [...currentTones, key];
        }
        
        // Update button states
        document.querySelectorAll('.color-tone-option').forEach((btn: any) => {
          const tone = btn.getAttribute('data-color-tone');
          const cat = btn.getAttribute('data-color-category');
          const btnKey = `${cat}:${tone}`;
          btn.classList.toggle('active', productState.filters.colorTones.includes(btnKey));
        });
        
        applyProductFilters(false);
      };
      
      (window as any).resetProductFilters = function () {
        productState.filters = {
          type: 'all',
          minPrice: PRODUCT_PRICE_MIN,
          maxPrice: PRODUCT_PRICE_MAX,
          shipping: [] as string[],
          colorTones: [] as string[],
          sort: 'likes',
        };
        applyProductFilters(false);
      };

      // ===== Load Dynamic Products from Firestore =====
      async function loadDynamicProducts() {
        if (!(window as any).fetchDynamicProductsHelper) return;
        const products = await (window as any).fetchDynamicProductsHelper();
        const grid = document.getElementById('main-product-grid');
        if (!grid) return;

        const visibleProducts = (products || []).filter((product: any) => !isReferenceProduct(product));

        if (!visibleProducts || visibleProducts.length === 0) {
          _cachedProductsSignature = '';
          _cachedProductsList = null;
          productState.allProducts = [];
          renderProductCards([]);
          syncProductFilterUI(0);
          return;
        }

        // Build a lightweight signature of key fields to detect real data changes
        const newSignature = visibleProducts.map((p: any) =>
          `${p.id}:${p.likes ?? 0}:${p.soldOut ?? 0}:${p.stockQuantity ?? 0}`
        ).join('|');

        const existingCards = grid.querySelectorAll('.product-card');

        if (newSignature === _cachedProductsSignature && existingCards.length > 0) {
          // Data unchanged and cards are already rendered — just sync wishlist hearts
          initializeWishlistHearts();
          return;
        }

        // Data changed or first load — update cache and re-render
        _cachedProductsSignature = newSignature;
        _cachedProductsList = visibleProducts;

        productState.allProducts = visibleProducts.map((product: any, index: number) => ({
          ...product,
          _originalIndex: index,
          _createdAtMs: getProductCreatedAtMs(product),
          _productType: getProductTypeKey(product),
          _shippingKey: getShippingFilterKey(product),
          _priceValue: Number(product.price || 0),
          _likesValue: Math.max(0, Number(product.likes || 0))
        }));

        const productPrices = productState.allProducts
          .map((product: any) => Number(product._priceValue ?? product.price ?? 0))
          .filter((price: number) => Number.isFinite(price));
        const highestProductPrice = productPrices.length > 0 ? Math.max(...productPrices) : PRODUCT_PRICE_MAX;
        PRODUCT_PRICE_MAX = Math.max(2000, Math.ceil(highestProductPrice));

        if (!Number.isFinite(productState.filters.minPrice) || productState.filters.minPrice > productState.filters.maxPrice) {
          productState.filters.minPrice = PRODUCT_PRICE_MIN;
        }
        if (!Number.isFinite(productState.filters.maxPrice) || productState.filters.maxPrice < PRODUCT_PRICE_MAX) {
          productState.filters.maxPrice = PRODUCT_PRICE_MAX;
        }

        applyProductFilters(false);
        if (isReadyLink) {
          setTimeout(() => {
            scrollToProductsSection();
          }, 150);
        }
      }


      updateCartUI();
      updateWishlistBadge();
      initializeWishlistHearts();
      syncProductFilterUI(productState.allProducts.length);
      loadDynamicProducts();

      const onWishlistSynced = () => {
        updateWishlistBadge();
        initializeWishlistHearts();
      };
      const onCartSynced = () => {
        updateCartUI();
      };
      window.addEventListener('bearhasflower-wishlist-updated', onWishlistSynced);
      window.addEventListener('bearhasflower-cart-updated', onCartSynced);

      // Listeners for cart/wishlist
      const cartBtn = document.getElementById('nav-cart-btn');
      if (cartBtn) cartBtn.onclick = () => { router.push('/cart'); };

      // Listeners for Notification Bell
      const notifBtn = document.getElementById('nav-notif-btn');
      const notifDropdown = document.getElementById('notif-dropdown');
      if (notifBtn && notifDropdown) {
        notifBtn.onclick = (e) => {
          if ((e.target as HTMLElement).closest('#notif-dropdown')) return;
          const isHidden = notifDropdown.style.display === 'none';
          notifDropdown.style.display = isHidden ? 'block' : 'none';

          // close profile dropdown if open
          const profileDropdown = document.getElementById('profile-dropdown');
          if (profileDropdown) profileDropdown.classList.remove('show');
        };
      }

      const handleNotifEvent = (e: any) => {
        const notifs = e.detail || [];
        const unreadNotifs = notifs.filter((n: any) => n.status !== 'read');
        const countEl = document.getElementById('notif-count');
        if (countEl) {
          countEl.textContent = String(unreadNotifs.length);
          countEl.style.display = unreadNotifs.length > 0 ? 'flex' : 'none';
        }
        const container = document.getElementById('notif-list-container');
        if (container) {
          if (notifs.length === 0) {
            container.innerHTML = '<div style="padding:20px; text-align:center; color:#a08a8e; font-size:0.9rem;">ไม่มีการแจ้งเตือน</div>';
          } else {
            container.innerHTML = notifs.map((n: any) => {
              const isRead = n.status === 'read';
              const titleColor = isRead ? '#a08a8e' : '#db8a9e';
              const textColor = isRead ? '#a08a8e' : '#5c4738';
              const bgStyle = isRead ? 'background:#fafafa;' : 'background:#fff;';
              const hoverOutBg = isRead ? '#fafafa' : '#fff';
              const dateStr = new Date(n.createdAt?.seconds * 1000 || Date.now()).toLocaleString('th-TH', {
                day: '2-digit', month: 'short', hour: '2-digit', minute: '2-digit'
              });

              // For custom-designed orders (with config), render BasketIcon instead of image
              // But prioritize imageUrl if available (for preset products with images)
              const isCustomOrder = !!n.config;
              const hasImageUrl = !!n.imageUrl && typeof n.imageUrl === 'string';
              // Check if imageUrl is the default ribbon image (used for custom products)
              const isDefaultRibbonImage = hasImageUrl && n.imageUrl.includes('ริบบิ้นแดง.jpg');
              // Simplified logic: show image if it exists and is not the default ribbon image
              const shouldShowImage = hasImageUrl && !isDefaultRibbonImage;
              const itemColors = isCustomOrder && n.config?.selectedColors ? n.config.selectedColors : ['#db8a9e', '#f8bbd0'];
              const c1 = itemColors[0] || '#F48FB1';
              const c2 = itemColors[1] || c1;
              const c3 = itemColors[2] || (itemColors.length > 1 ? itemColors[0] : c1);

              let iconHtml = '';
              if (shouldShowImage) {
                // Use product cover image if available
                const imgUrl = n.imageUrl;
                iconHtml = '<img src="' + imgUrl + '" alt="Product" style="width:100%; height:100%; object-fit:cover;" onerror="this.style.display=\'none\'; this.parentElement.innerHTML=\'🌸\';" />';
              } else if (isCustomOrder) {
                // Render BasketIcon SVG with colors (matching the BasketIcon component)
                iconHtml = '<svg height="40" width="40" viewBox="0 0 512 512" style="filter: drop-shadow(0px 4px 6px ' + c1 + '40);">' +
                  '<path style="fill: #834E00" d="M401.171,150.142C401.171,67.354,333.818,0,251.031,0S100.889,67.354,100.889,150.142v74.557 c0,0.044,0.007,0.086,0.007,0.131c0.002,0.23,0.023,0.461,0.035,0.691c0.017,0.344,0.032,0.689,0.07,1.026 c0.006,0.045,0.003,0.089,0.009,0.134l33.31,271.053c1,8.146,7.919,14.266,16.126,14.266h201.168c8.207,0,15.125-6.12,16.126-14.266 l33.309-271.053c0.006-0.045,0.004-0.089,0.009-0.134c0.038-0.338,0.054-0.682,0.07-1.026c0.011-0.231,0.033-0.461,0.035-0.691 c0-0.044,0.007-0.086,0.007-0.131v-74.557H401.171z M133.384,150.142c0-64.871,52.777-117.647,117.647-117.647 s117.647,52.776,117.647,117.647v58.31H133.384V150.142z" />' +
                  '<path style="fill: #DF871E" d="M100.93,225.521c0.002,0.044,0.007,0.087,0.009,0.131h300.182c0.002-0.044,0.007-0.086,0.009-0.131 c0.011-0.231,0.034-0.461,0.035-0.691c0-0.045,0.007-0.086,0.007-0.131v-74.557C401.171,67.354,333.819,0,251.031,0 c-82.788,0-150.142,67.354-150.142,150.142v74.557c0,0.044,0.007,0.086,0.007,0.131C100.897,225.06,100.919,225.29,100.93,225.521z M133.384,150.142c0-64.871,52.777-117.647,117.647-117.647c64.871,0,117.647,52.776,117.647,117.647v58.31H133.384V150.142z" />' +
                  '<path style="fill: #A66300" d="M250.817,208.451H133.384v-58.31c0-64.799,52.662-117.528,117.434-117.644V0.002 c-82.692,0.116-149.93,67.422-149.93,150.14v74.557c0,0.044,0.007,0.086,0.007,0.131c0.002,0.23,0.023,0.46,0.035,0.691 c0.018,0.344,0.032,0.689,0.07,1.026c0.006,0.045,0.003,0.089,0.009,0.134l33.31,271.053c1,8.146,7.919,14.266,16.126,14.266 h100.371V208.451H250.817z" />' +
                  '<path style="fill: #EDA637" d="M100.93,225.521c0.002,0.044,0.007,0.087,0.009,0.131h149.878v-17.199H133.384v-58.31 c0-64.799,52.662-117.528,117.434-117.644V0.002c-82.692,0.116-149.93,67.422-149.93,150.14v74.557c0,0.044,0.007,0.086,0.007,0.131 C100.897,225.06,100.919,225.29,100.93,225.521z" />' +
                  '<g><polygon style="fill: #834E00" points="382.876,374.577 119.185,374.577 123.302,408.075 378.759,408.075" /><polygon style="fill: #834E00" points="374.922,439.293 127.139,439.293 131.256,472.791 370.807,472.791" /></g>' +
                  '<g><polygon style="fill: #704300" points="251.031,374.577 251.031,408.075 378.759,408.075 382.876,374.577" /><polygon style="fill: #704300" points="251.031,439.293 251.031,472.791 370.807,472.791 374.922,439.293" /></g>' +
                  '<g opacity="0.9"><path fill="' + c1 + '" d="M302.957,167.299h-42.325l-3.043-54.663c-0.773-13.897,10.287-25.59,24.206-25.59l0,0 c13.917,0,24.978,11.693,24.204,25.589L302.957,167.299z" /><path fill="' + c1 + '" d="M268.194,154.882l19.428,37.602l-47.168,27.794c-11.991,7.066-27.456,2.607-33.844-9.758l0,0 c-6.388-12.365-1.078-27.558,11.624-33.25L268.194,154.882z" /><path fill="' + c1 + '" d="M295.396,154.882l-19.428,37.602l47.168,27.794c11.991,7.066,27.456,2.607,33.844-9.758l0,0 c6.388-12.365,1.077-27.558-11.624-33.25L295.396,154.882z" /></g>' +
                  '<g opacity="0.7"><path fill="' + c1 + '" d="M295.396,188.467l-19.428-37.602l47.168-27.794c11.991-7.066,27.456-2.607,33.844,9.758l0,0 c6.388,12.365,1.077,27.558-11.624,33.25L295.396,188.467z" /><path fill="' + c1 + '" d="M268.194,188.467l19.428-37.602l-47.168-27.794c-11.991-7.066-27.456-2.607-33.844,9.758l0,0 c-6.388,12.365-1.078,27.558,11.624,33.25L268.194,188.467z" /><path fill="' + c1 + '" d="M260.632,176.05h42.325l3.043,54.663c0.774,13.896-10.286,25.589-24.204,25.589l0,0 c-13.918,0-24.978-11.693-24.204-25.589L260.632,176.05z" /></g>' +
                  '<circle style="fill: #FACE17" cx="282.521" cy="170.716" r="24.903" />' +
                  '<g opacity="0.8"><path fill="' + c2 + '" d="M180.174,200.726h-42.325l-3.043-54.663c-0.774-13.896,10.286-25.589,24.204-25.589l0,0 c13.918,0,24.978,11.693,24.204,25.589L180.174,200.726z" /><path fill="' + c2 + '" d="M145.411,188.308l19.428,37.602l-47.168,27.794c-11.991,7.066-27.456,2.607-33.844-9.758l0,0 c-6.388-12.365-1.078-27.558,11.624-33.25L145.411,188.308z" /><path fill="' + c2 + '" d="M172.613,188.308l-19.428,37.602l47.168,27.794c11.991,7.066,27.456,2.607,33.844-9.758l0,0 c6.388-12.365,1.078-27.558-11.624-33.25L172.613,188.308z" /></g>' +
                  '<g opacity="0.6"><path fill="' + c2 + '" d="M172.613,221.893l-19.428-37.602l47.168-27.794c11.991-7.066,27.456-2.607,33.844,9.758l0,0 c6.388,12.365,1.078,27.558-11.624,33.25L172.613,221.893z" /><path fill="' + c2 + '" d="M145.411,221.893l19.428-37.602l-47.168-27.794c-11.991-7.066-27.456-2.607-33.844,9.758l0,0 c-6.388,12.365,1.078,27.558,11.624,33.25L145.411,221.893z" /><path fill="' + c2 + '" d="M137.85,209.477h42.325l3.043,54.663c0.774,13.896-10.286,25.589-24.204,25.589l0,0 c-13.918,0-24.978-11.693-24.204-25.589L137.85,209.477z" /></g>' +
                  '<circle style="fill: #FACE17" cx="159.74" cy="204.147" r="24.903" />' +
                  '<g opacity="0.95"><path fill="' + c3 + '" d="M374.151,245.227h-42.325l-3.043-54.663c-0.774-13.896,10.286-25.589,24.204-25.589l0,0 c13.918,0,24.978,11.693,24.204,25.589L374.151,245.227z" /><path fill="' + c3 + '" d="M339.388,232.81l19.428,37.602l-47.168,27.794c-11.991,7.066-27.456,2.607-33.844-9.758l0,0 c-6.388-12.365-1.078-27.558,11.624-33.25L339.388,232.81z" /><path fill="' + c3 + '" d="M366.59,232.81l-19.428,37.602l47.168,27.794c11.991,7.066,27.456,2.607,33.844-9.758l0,0 c6.388-12.365,1.078-27.558-11.624-33.25L366.59,232.81z" /></g>' +
                  '<g opacity="0.75"><path fill="' + c3 + '" d="M366.59,266.395l-19.428-37.602l47.168-27.794c11.991-7.066,27.456-2.607,33.844,9.758l0,0 c6.388,12.365,1.078,27.558-11.624,33.25L366.59,266.395z" /><path fill="' + c3 + '" d="M339.388,266.395l19.428-37.602l-47.168-27.794c-11.991-7.066-27.456-2.607-33.844,9.758l0,0 c-6.388,12.365,1.078,27.558,11.624,33.25L339.388,266.395z" /><path fill="' + c3 + '" d="M331.826,253.979h42.325l3.043,54.663c0.774,13.896-10.286,25.589-24.204,25.589l0,0 c-13.918,0-24.978-11.693-24.204-25.589L331.826,253.979z" /></g>' +
                  '<circle style="fill: #FACE17" cx="353.715" cy="248.649" r="24.903" />' +
                  '</svg>';
              } else {
                const imgUrl = '/images/logo-placeholder.png';
                iconHtml = '<img src="' + imgUrl + '" style="width:100%; height:100%; object-fit:cover;" />';
              }

              return '<div class="notif-item" onclick="handleNotifClick(&quot;' + n.id + '&quot;)" style="display:flex; gap:12px; padding:16px; border-bottom:1px solid #fdf5f6; cursor:pointer; transition:all 0.2s; align-items:center;' + bgStyle + '" onmouseover="this.style.background=&quot;#fffafb&quot;; this.style.transform=&quot;translateY(-1px)&quot;" onmouseout="this.style.background=&quot;' + hoverOutBg + '&quot;; this.style.transform=&quot;none&quot;">' +
                '<div style="flex-shrink:0; width:40px; height:40px; border-radius:10px; overflow:hidden; border:1px solid #fdf5f6; position:relative; box-shadow:0 2px 8px rgba(219,138,158,0.1); background:#fff;">' +
                iconHtml +
                (!isRead ? '<div style="position:absolute; top:0px; right:0px; width:10px; height:10px; background:#e74c3c; border-radius:50%; border:2px solid #fff;"></div>' : '') +
                '</div>' +
                '<div style="flex-grow:1; display:flex; flex-direction:column; gap:4px; min-width:0;">' +
                '<div style="font-weight:700; color:' + titleColor + '; font-size:0.95rem; white-space:nowrap; overflow:hidden; text-overflow:ellipsis;">' + (n.title || '') + '</div>' +
                '<div style="color:' + textColor + '; font-size:0.85rem; line-height:1.4; display:-webkit-box; -webkit-line-clamp:2; -webkit-box-orient:vertical; overflow:hidden;">' + (n.message || '') + '</div>' +
                '<div style="color:#a08a8e; font-size:0.75rem; font-weight:500;">' + dateStr + '</div>' +
                '</div>' +
                '<div style="flex-shrink:0; color:#db8a9e; opacity:' + (isRead ? '0.4' : '1') + '; display:flex; align-items:center; justify-content:center; width:28px; height:28px; border-radius:50%; background:' + (isRead ? 'transparent' : '#fffafb') + ';">' +
                '<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round">' +
                '<path d="M9 18l6-6-6-6"/>' +
                '</svg>' +
                '</div>' +
                '</div>';
            }).join('');
          }
        }
      };

      window.addEventListener('bearhasflower-notifs', handleNotifEvent);

      (window as any).handleNotifClick = async (notifId: string) => {
        try {
          const { db } = await import('@/lib/firebase');
          const { doc, updateDoc } = await import('firebase/firestore');
          await updateDoc(doc(db, 'notifications', notifId), { status: 'read' });
          window.location.href = '/cart?tab=history';
        } catch (e) {
          console.error(e);
          window.location.href = '/cart?tab=history';
        }
      };

      (window as any).handleClearAllNotifs = () => {
        const modal = document.getElementById('clear-notif-modal');
        if (modal) {
          modal.classList.add('show');
          document.body.style.overflow = 'hidden';
        }
      };

      (window as any).confirmClearNotifs = async () => {
        try {
          const { db, auth } = await import('@/lib/firebase');
          const { collection, query, where, getDocs, deleteDoc, doc } = await import('firebase/firestore');
          const user = auth.currentUser;
          if (!user) {
            alert('กรุณาเข้าสู่ระบบก่อน');
            return;
          }

          const q = query(
            collection(db, 'notifications'),
            where('userId', '==', user.uid)
          );
          const snapshot = await getDocs(q);
          const deletePromises = snapshot.docs.map(docSnap => deleteDoc(doc(db, 'notifications', docSnap.id)));
          await Promise.all(deletePromises);

          // Refresh the notification list
          const container = document.getElementById('notif-list-container');
          if (container) {
            container.innerHTML = '<div style="padding:20px; text-align:center; color:#a08a8e; font-size:0.9rem;">ไม่มีการแจ้งเตือน</div>';
          }
          const countEl = document.getElementById('notif-count');
          if (countEl) {
            countEl.style.display = 'none';
          }

          // Close modal
          const modal = document.getElementById('clear-notif-modal');
          if (modal) {
            modal.classList.remove('show');
            document.body.style.overflow = '';
          }

          // Close dropdown
          const dropdown = document.getElementById('notif-dropdown');
          if (dropdown) {
            dropdown.style.display = 'none';
          }
        } catch (e) {
          console.error('Error clearing notifications:', e);
          alert('เกิดข้อผิดพลาดในการล้างประวัติการแจ้งเตือน');
        }
      };

      (window as any).cancelClearNotifs = () => {
        const modal = document.getElementById('clear-notif-modal');
        if (modal) {
          modal.classList.remove('show');
          document.body.style.overflow = '';
        }
      };

      // ===== Hamburger / Drawer =====
      const hamburger = document.getElementById('hamburger-btn');
      const drawer = document.getElementById('mobile-drawer');
      const backdrop = document.getElementById('drawer-backdrop');
      const navbar = document.querySelector('.navbar');

      if (hamburger && drawer && backdrop) {
        const toggleDrawer = () => {
          const isOpen = drawer.classList.contains('open');
          if (isOpen) {
            drawer.classList.remove('open');
            hamburger.classList.remove('open');
            navbar?.classList.remove('drawer-open');
            document.body.style.overflow = '';
          } else {
            drawer.classList.add('open');
            hamburger.classList.add('open');
            navbar?.classList.add('drawer-open');
            document.body.style.overflow = 'hidden';
          }
        };
        const closeDrawer = () => {
          drawer.classList.remove('open');
          hamburger.classList.remove('open');
          navbar?.classList.remove('drawer-open');
          document.body.style.overflow = '';
        };

        hamburger.onclick = toggleDrawer;
        backdrop.onclick = closeDrawer;
        drawer.querySelectorAll('.drawer-link').forEach((a: any) => a.onclick = closeDrawer);
      }

      // ===== Bottom Tab Bar & Navigation Highlight =====
      let isProgrammaticScroll = false;
      let scrollTimer: any = null;

      const setActiveTab = (tabKey: string) => {
        const tabMap: Record<string, string> = {
          'home': 'tab-home',
          'categories': 'tab-cat',
          'products': 'tab-prod',
          'wishlist': 'tab-wishlist-tab'
        };
        const targetId = tabMap[tabKey] || tabKey;
        const allTabs = document.querySelectorAll('.tab-item');
        allTabs.forEach((t: any) => {
          if (t.id === targetId) {
            t.classList.add('active');
          } else {
            t.classList.remove('active');
          }
        });

        // Sync desktop nav links
        const navLinks = document.querySelectorAll('.nav-links a');
        navLinks.forEach((a: any) => {
          const href = a.getAttribute('href') || '';
          if ((tabKey === 'categories' && href === '#categories') ||
              (tabKey === 'products' && href === '#products')) {
            a.classList.add('active');
          } else if (href.startsWith('#')) {
            a.classList.remove('active');
          }
        });

        // Sync drawer links
        const drawerLinks = document.querySelectorAll('.drawer-link');
        drawerLinks.forEach((a: any) => {
          const href = a.getAttribute('href') || '';
          if ((tabKey === 'categories' && href === '#categories') ||
              (tabKey === 'products' && href === '#products')) {
            a.classList.add('active');
          } else if (href.startsWith('#')) {
            a.classList.remove('active');
          }
        });
      };

      const scrollToTarget = (href: string) => {
        if (!href || href === '#' || href === '#home') {
          setActiveTab('home');
          isProgrammaticScroll = true;
          window.scrollTo({ top: 0, behavior: 'smooth' });
          clearTimeout(scrollTimer);
          scrollTimer = setTimeout(() => { isProgrammaticScroll = false; }, 800);
          return;
        }

        const target = document.querySelector(href);
        if (target) {
          if (href === '#categories') setActiveTab('categories');
          else if (href === '#products') setActiveTab('products');

          isProgrammaticScroll = true;
          const rect = target.getBoundingClientRect();
          const targetTop = rect.top + window.scrollY - 70;
          window.scrollTo({ top: Math.max(0, targetTop), behavior: 'smooth' });
          clearTimeout(scrollTimer);
          scrollTimer = setTimeout(() => { isProgrammaticScroll = false; }, 800);
        }
      };

      // Handle bottom tab clicks
      const tabItems = document.querySelectorAll('.tab-item');
      tabItems.forEach((tab: any) => {
        tab.onclick = (e: MouseEvent) => {
          const href = tab.getAttribute('href') || '';
          if (href.startsWith('#')) {
            e.preventDefault();
            scrollToTarget(href);
          }
        };
      });

      // Intercept nav-logo clicks on homepage so it smoothly scrolls to top without page reload
      document.querySelectorAll('.nav-logo').forEach((logo: any) => {
        logo.onclick = (e: MouseEvent) => {
          const href = logo.getAttribute('href');
          if (href === '/' || href === '#' || !href) {
            e.preventDefault();
            scrollToTarget('#');
          }
        };
      });

      // Smooth Scroll for other anchor links
      document.querySelectorAll('a[href^="#"]').forEach((anchor: any) => {
        if (anchor.classList.contains('tab-item')) return;
        anchor.onclick = function (this: HTMLElement, e: any) {
          const href = this.getAttribute('href') || '';
          if (!href) return;
          e.preventDefault();
          scrollToTarget(href);

          if (this.classList.contains('drawer-link')) {
            const drawer = document.getElementById('mobile-drawer');
            const hamburger = document.getElementById('hamburger-btn');
            const navbar = document.querySelector('.navbar');
            if (drawer && hamburger) {
              drawer.classList.remove('open');
              hamburger.classList.remove('open');
              navbar?.classList.remove('drawer-open');
              document.body.style.overflow = '';
            }
          }
        };
      });

      // Scrollspy: update menu bar icon color based on scroll position
      const handleScrollspy = () => {
        if (isProgrammaticScroll) return;
        const scrollY = window.scrollY;
        const categoriesEl = document.getElementById('categories');
        const productsEl = document.getElementById('products');

        const catTop = categoriesEl ? categoriesEl.getBoundingClientRect().top + scrollY - 200 : Infinity;
        const prodTop = productsEl ? productsEl.getBoundingClientRect().top + scrollY - 200 : Infinity;

        if (scrollY >= prodTop) {
          setActiveTab('products');
        } else if (scrollY >= catTop) {
          setActiveTab('categories');
        } else {
          setActiveTab('home');
        }
      };

      let scrollThrottle: any = null;
      const onScrollListener = () => {
        if (!scrollThrottle) {
          scrollThrottle = requestAnimationFrame(() => {
            handleScrollspy();
            scrollThrottle = null;
          });
        }
      };
      window.addEventListener('scroll', onScrollListener, { passive: true });

      // Check initial URL hash
      if (window.location.hash === '#categories') {
        setActiveTab('categories');
      } else if (window.location.hash === '#products') {
        setActiveTab('products');
      }

      // ===== Profile Dropdown Toggle =====
      const profileBtn = document.getElementById('nav-profile-btn');
      const profileDropdown = document.getElementById('profile-dropdown');
      const clickOutsideHandler = (e: any) => {
        if (profileDropdown && profileBtn && !profileDropdown.contains(e.target) && !profileBtn.contains(e.target)) {
          profileDropdown.classList.remove('show');
        }
        if (notifDropdown && notifBtn && !notifDropdown.contains(e.target) && !notifBtn.contains(e.target)) {
          notifDropdown.style.display = 'none';
        }
      };

      if (profileBtn && profileDropdown) {
        profileBtn.onclick = (e) => {
          e.stopPropagation();
          profileDropdown.classList.toggle('show');
          if (notifDropdown) notifDropdown.style.display = 'none';
        };
      }
      document.addEventListener('click', clickOutsideHandler);

      // ===== Scroll Reveal (IntersectionObserver) =====

      // Helper: reveal sections/standalone elements simply
      const sectionRevealObserver = new IntersectionObserver(
        (entries) => {
          entries.forEach((entry) => {
            if (entry.isIntersecting) {
              entry.target.classList.add('revealed');
              sectionRevealObserver.unobserve(entry.target);
            }
          });
        },
        { threshold: 0.18, rootMargin: '0px 0px -80px 0px' }
      );

      // Observe all standalone reveal elements (exclude cards which use row reveal)
      document.querySelectorAll('[data-reveal]:not(.category-card):not(.product-card)').forEach((el) => {
        sectionRevealObserver.observe(el);
      });

      // Category cards row-by-row reveal
      const catSection = document.querySelector('.section-two-content') as HTMLElement | null;
      setupRowReveal(catSection, '.category-card[data-reveal]', 120);

      // Initial SSR product cards row-by-row reveal
      const mainGrid = document.getElementById('main-product-grid');
      setupRowReveal(mainGrid, '.product-card[data-reveal]', 90);

      // Cleanup on re-run
      return () => {
        clearInterval(slideshowInterval);
        clearTimeout(scrollTimer);
        window.removeEventListener('scroll', onScrollListener);
        document.removeEventListener('click', clickOutsideHandler);
        window.removeEventListener('bearhasflower-notifs', handleNotifEvent);
        sectionRevealObserver.disconnect();
      };
    };

    // Register handleLogout on window BEFORE initApp() so it's available immediately
    (window as any).handleLogout = async () => {
      const ok = await (window as any).showBeautifulConfirm('คุณต้องการออกจากระบบใช่หรือไม่?', 'ยืนยันการออกจากระบบ');
      if (ok) {
        await signOut(auth);
        window.location.reload();
      }
    };

    // Run once on mount only — auth UI updates happen via updateUserAuthDOM directly
    const cleanup = initApp();

    return cleanup;
  }, []);

  return (
    <>
      <div
        suppressHydrationWarning
        dangerouslySetInnerHTML={{
        __html: `

  <!-- Navbar -->
  <nav class="navbar">
    <div class="navbar-inner">
      <a href="/" class="nav-logo">"Bear has flower"</a>
      <ul class="nav-links">
        <li><a href="#categories">คอลเลกชัน</a></li>
        <li><a href="#products">สินค้า</a></li>
        <li><a href="/wishlist">ถูกใจ</a></li>
        <li><a href="/about">เกี่ยวกับเรา</a></li>
        <li><a href="/contact">ติดต่อ</a></li>
      </ul>
      <div style="display:flex;align-items:center;gap:4px;">
        
        <!-- Notification Bell -->
        <div class="nav-cart" id="nav-notif-btn" title="การแจ้งเตือน" style="position:relative; margin-top:5px;">
          <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round">
            <path d="M18 8A6 6 0 0 0 6 8c0 7-3 9-3 9h18s-3-2-3-9"></path>
            <path d="M13.73 21a2 2 0 0 1-3.46 0"></path>
          </svg>
          <span class="nav-cart-badge" id="notif-count" style="display:none;background:#e74c3c;">0</span>
          
          <div class="profile-dropdown" id="notif-dropdown" style="display:none; position:absolute; top:40px; right:-50px; background:#fff; border-radius:12px; box-shadow:0 10px 25px rgba(0,0,0,0.1); width:380px; max-height:400px; overflow-y:auto; z-index:100; border: 1px solid #fdf5f6; cursor:default;">
            <div style="padding:15px; font-weight:700; border-bottom:1px solid #fdf5f6; color:#5c4738; display:flex; justify-content:space-between; align-items:center;">
              <span>การแจ้งเตือน</span>
              <button onclick="handleClearAllNotifs()" style="border:none; background:none; color:#db8a9e; cursor:pointer; padding:8px; border-radius:8px; transition:all 0.2s; display:flex; align-items:center; justify-content:center; margin-left:8px;" onmouseover="this.style.background='#fdf5f6'" onmouseout="this.style.background='none'" title="ล้างทั้งหมด">
                <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
                  <polyline points="3 6 5 6 21 6"></polyline>
                  <path d="M19 6v14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V6m3 0V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2"></path>
                  <line x1="10" y1="11" x2="10" y2="17"></line>
                  <line x1="14" y1="11" x2="14" y2="17"></line>
                </svg>
              </button>
            </div>
            <div id="notif-list-container">
              <div style="padding:20px; text-align:center; color:#a08a8e; font-size:0.9rem;">ไม่มีการแจ้งเตือน</div>
            </div>
          </div>
        </div>

        <div class="nav-cart" id="nav-cart-btn" title="ตะกร้าสินค้า">
          <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8"
            stroke-linecap="round" stroke-linejoin="round">
            <path d="M6 2 3 6v14a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2V6l-3-4z" />
            <line x1="3" y1="6" x2="21" y2="6" />
            <path d="M16 10a4 4 0 0 1-8 0" />
          </svg>
          <span class="nav-cart-badge" id="cart-count" style="display:none;background:#e74c3c;">0</span>
        </div>

        <!-- Profile Menu -->
        <div class="nav-profile-container" id="nav-profile-container">
          <div class="nav-profile-btn" id="nav-profile-btn" title="บัญชีผู้ใช้">
            <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8"
              stroke-linecap="round" stroke-linejoin="round">
              <path d="M20 21v-2a4 4 0 0 0-4-4H8a4 4 0 0 0-4 4v2" />
              <circle cx="12" cy="7" r="4" />
            </svg>
          </div>
          <div class="profile-dropdown" id="profile-dropdown">
            <div class="profile-dropdown-header no-border">
              <span class="welcome-text">ยินดีต้อนรับ</span>
            </div>
            <a href="/login" class="profile-dropdown-item login-link">
              <span>เข้าสู่ระบบ / สมัครสมาชิก</span>
            </a>
          </div>
        </div>

        <button class="nav-hamburger" id="hamburger-btn" aria-label="เมนู">
          <span></span><span></span><span></span>
        </button>
      </div>
    </div>
  </nav>

  <!-- Mobile Drawer -->
  <div class="mobile-drawer" id="mobile-drawer">
    <div class="drawer-backdrop" id="drawer-backdrop"></div>
    <div class="drawer-panel">
      <div class="drawer-logo">"Bear has flower"</div>

      <div id="drawer-user-info"></div>
      <div id="drawer-admin-link"></div>

      <a href="#categories" class="drawer-link">
        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"
          stroke-linejoin="round">
        <rect x="3" y="3" width="7" height="7" rx="1.5"></rect>
        <rect x="14" y="3" width="7" height="7" rx="1.5"></rect>
        <rect x="14" y="14" width="7" height="7" rx="1.5"></rect>
        <rect x="3" y="14" width="7" height="7" rx="1.5"></rect>
        </svg>
        คอลเลกชัน
      </a>
      <a href="#products" class="drawer-link">
        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"
          stroke-linejoin="round">
        <path d="M4 8h16l-1.5 13H5.5L4 8z"></path>
        <path d="M16 8v-2a4 4 0 0 0-8 0v2"></path>
        </svg>
        สินค้า
      </a>
      <a href="/about" class="drawer-link">
        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"
          stroke-linejoin="round">
        <path d="M17 21v-2a4 4 0 0 0-4-4H5a4 4 0 0 0-4 4v2"></path>
        <circle cx="9" cy="7" r="4"></circle>
        <path d="M23 21v-2a4 4 0 0 0-3-3.87"></path>
        <path d="M16 3.13a4 4 0 0 1 0 7.75"></path>
        </svg>
        เกี่ยวกับเรา
      </a>
      <a href="/contact" class="drawer-link">
        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"
          stroke-linejoin="round">
        <path
          d="M22 16.92v3a2 2 0 0 1-2.18 2 19.79 19.79 0 0 1-8.63-3.07 19.5 19.5 0 0 1-6-6 19.79 19.79 0 0 1-3.07-8.67A2 2 0 0 1 4.11 2h3a2 2 0 0 1 2 1.72 12.84 12.84 0 0 0 .7 2.81 2 2 0 0 1-.45 2.11L8.09 9.91a16 16 0 0 0 6 6l1.27-1.27a2 2 0 0 1 2.11-.45 12.84 12.84 0 0 0 2.81.7A2 2 0 0 1 22 16.92z">
        </path>
        </svg>
        ติดต่อ
      </a>

      <div style="border-top: 1px solid #fdf5f6;" id="drawer-auth-btn-wrap">
        <a href="/login" class="drawer-link">
          <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
            <path d="M15 3h4a2 2 0 0 1 2 2v14a2 2 0 0 1-2 2h-4"></path>
            <polyline points="10 17 15 12 10 7"></polyline>
            <line x1="15" y1="12" x2="3" y2="12"></line>
          </svg>
          เข้าสู่ระบบ / สมัครสมาชิก
        </a>
      </div>
    </div>
  </div>

  <!-- Bottom Tab Bar (Mobile) -->
  <div class="bottom-tab-bar" id="bottom-tab-bar">
    <div class="tab-inner">
      <a href="#" class="tab-item active" id="tab-home">
        <span class="tab-icon">
          <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"
            stroke-linejoin="round" class="nav-svg">
            <path class="icon-fill" d="M3 9l9-7 9 7v11a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z"></path>
          </svg>
        </span>
        <span class="tab-label">หน้าหลัก</span>
      </a>
      <a href="#categories" class="tab-item" id="tab-cat">
        <span class="tab-icon">
          <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"
            stroke-linejoin="round" class="nav-svg">
            <rect class="icon-fill" x="3" y="3" width="7" height="7" rx="1.5"></rect>
            <rect class="icon-fill" x="14" y="3" width="7" height="7" rx="1.5"></rect>
            <rect class="icon-fill" x="14" y="14" width="7" height="7" rx="1.5"></rect>
            <rect class="icon-fill" x="3" y="14" width="7" height="7" rx="1.5"></rect>
          </svg>
        </span>
        <span class="tab-label">คอลเลกชัน</span>
      </a>
      <a href="#products" class="tab-item" id="tab-prod">
        <span class="tab-icon">
          <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"
            stroke-linejoin="round" class="nav-svg">
            <path class="icon-fill" d="M4 8h16l-1.5 13H5.5L4 8z"></path>
            <path d="M16 8v-2a4 4 0 0 0-8 0v2"></path>
          </svg>
        </span>
        <span class="tab-label">สินค้า</span>
      </a>
      <a href="/wishlist" class="tab-item" id="tab-wishlist-tab">
        <span class="tab-icon">
          <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"
            stroke-linejoin="round" class="nav-svg">
            <path class="icon-fill" d="M21 8.25c0-2.485-2.099-4.5-4.688-4.5-1.935 0-3.597 1.126-4.312 2.733-.715-1.607-2.377-2.733-4.313-2.733C5.1 3.75 3 5.765 3 8.25c0 7.22 9 12 9 12s9-4.78 9-12Z" />
          </svg>
          <span id="tab-wishlist-badge" style="position:absolute;top:-6px;right:-8px;background:var(--rose-gold);color:#fff;border-radius:50%;width:16px;height:16px;font-size:.6rem;display:flex;align-items:center;justify-content:center;font-weight:700;border:2px solid #fff;display:none;">0</span>
        </span>
        <span class="tab-label">ถูกใจ</span>
      </a>
    </div>
  </div>

  <!-- Hero -->
  <section class="hero">
    <div class="banner-container">
      <div class="slides" id="slides">
        <div class="slide">
          <div class="slide-overlay">
            <p class="slide-tagline">BEAUTIFUL FOREVER, MEANINGFUL ALWAYS.</p>
            <h1 class="slide-heading">BEAR HAS FLOWER</h1>
            <p class="slide-desc">ดอกไม้ประดิษฐ์สุดพิเศษ ออกแบบด้วยใจ<br/>เพื่อส่งต่อความทรงจำดีๆ ในทุกโอกาส</p>
            <a href="#products" class="slide-cta" onclick="event.preventDefault(); (function(){ var el=document.getElementById('products'); if(!el) return; var top=el.getBoundingClientRect().top + window.scrollY - 80; window.scrollTo({top: top, behavior: 'smooth'}); })()">เลือกซื้อดอกไม้</a>
          </div>
        </div>

        <div class="slide" onclick="window.location.href='/login'" style="cursor:pointer;">
        </div>
        <div class="slide" onclick="window.open('https://line.me/ti/g2/DWiHGO3pg2QUjM0ikHEFrqB4AddZTnsjTbjmrA?utm_source=invitation&utm_medium=link_copy&utm_campaign=default', '_blank')" style="cursor:pointer;">
        </div>
      </div>
      <button class="banner-btn prev" id="btn-prev" onclick="moveSlide(-1)" aria-label="ก่อนหน้า">&#10094;</button>
      <button class="banner-btn next" id="btn-next" onclick="moveSlide(1)" aria-label="ถัดไป">&#10095;</button>
      <div class="banner-dots" id="banner-dots">
        <div class="dot active" onclick="goSlide(0)"></div>
        <div class="dot" onclick="goSlide(1)"></div>
        <div class="dot" onclick="goSlide(2)"></div>
      </div>
    </div>

    <div id="store-closed-notice-mount"></div>
  </section>

  <!-- Welcome -->
  <section class="welcome-section" data-reveal="fade-up">
    <div class="divider-line">
      <span class="welcome-title">Welcome</span>
    </div>
    <p class="slogan" data-reveal="fade-up" data-reveal-delay="1">"ให้ดอกไม้ของเรา แทนความทรงจำที่ไม่มีวันเหี่ยวเฉา"</p>
    <a href="/design-bouquet" class="order-btn" id="design-btn" data-reveal="scale-up" data-reveal-delay="2">ออกแบบช่อดอกไม้</a>
  </section>

  <!-- Category Section -->
  <div class="section-heading" id="categories" data-reveal="fade-up">
    <h2>Collections</h2>
    <p class="subtitle">คอลเลกชัน</p>
  </div>

  <section class="section-two">
    <div class="section-two-content">

      <div class="category-card" id="cat-glitter" onclick="filterProducts('glitter')" style="cursor: pointer;" data-reveal="zoom">
        <div class="cat-bg cat-bg-1"></div>
        <div class="cat-deco"></div>
        <div class="cat-overlay">
          <h3 class="cat-title">ดอกกุหลาบ<br>กลิตเตอร์</h3>
        </div>
      </div>

      <div class="category-card" id="cat-velvet" onclick="filterProducts('velvet')" style="cursor: pointer;" data-reveal="zoom">
        <div class="cat-bg cat-bg-2"></div>
        <div class="cat-deco"></div>
        <div class="cat-overlay">
          <h3 class="cat-title">ดอกไม้<br>ลวดกำมะหยี่</h3>
        </div>
      </div>

      <div class="category-card" id="cat-artificial" onclick="filterProducts('artificial')" style="cursor: pointer;" data-reveal="zoom">
        <div class="cat-bg cat-bg-3"></div>
        <div class="cat-deco"></div>
        <div class="cat-overlay">
          <h3 class="cat-title">ดอกไม้<br>ประดิษฐ์</h3>
        </div>
      </div>

      <div class="category-card" id="cat-reference" onclick="filterProducts('money_bouquet')" style="cursor: pointer;" data-reveal="zoom">
        <div class="cat-bg cat-bg-reference"></div>
        <div class="cat-deco"></div>
        <div class="cat-overlay">
          <h3 class="cat-title">ดอกไม้<br>ธนบัตร</h3>
        </div>
      </div>

    </div>
  </section>

  <!-- Products Section -->
  <div class="section-heading" id="products" onclick="filterProducts('all')" style="cursor:pointer;" title="แสดงสินค้าทั้งหมด" data-reveal="fade-up">
    <h2>Our Products</h2>
    <p class="subtitle">สินค้าของเรา</p>
  </div>

  <div class="product-filter-shell" id="product-filter-shell" data-reveal="fade-up">
    <div class="product-filter-top-bar" style="max-width: 1280px; margin: 0 auto; display: flex; justify-content: flex-start; align-items: center; gap: 10px;">
      <button class="product-filter-toggle" id="product-filter-toggle" type="button" onclick="toggleProductFilters()" aria-expanded="false" aria-controls="product-filter-panel" aria-label="ตัวกรองสินค้า">
        <span class="product-filter-toggle-icon" aria-hidden="true">
          <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round">
            <line x1="4" y1="6" x2="20" y2="6"></line>
            <line x1="7" y1="12" x2="17" y2="12"></line>
            <line x1="10" y1="18" x2="14" y2="18"></line>
          </svg>
        </span>
        <span class="product-filter-toggle-text">ตัวกรอง</span>
      </button>

      <div class="product-sort-box" id="product-sort-box">
        <button type="button" class="product-sort-trigger" id="product-sort-trigger"
          onclick="toggleSortDropdown()" aria-haspopup="listbox" aria-expanded="false"
          aria-label="เรียงลำดับสินค้า">
          <span class="product-sort-trigger-text" id="product-sort-label">ยอดนิยม</span>
          <span class="product-sort-arrow" aria-hidden="true">
            <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round">
              <polyline points="6 9 12 15 18 9"></polyline>
            </svg>
          </span>
        </button>
        <div class="product-sort-dropdown" id="product-sort-dropdown" role="listbox" aria-label="ตัวเลือกการเรียง">
          <button type="button" class="product-sort-option active" data-sort-value="likes" role="option" aria-selected="true" onclick="selectSortOption('likes', 'ยอดนิยม', this)">ยอดนิยม</button>
          <button type="button" class="product-sort-option" data-sort-value="ready" role="option" aria-selected="false" onclick="selectSortOption('ready', 'ช่อพร้อมส่ง', this)">ช่อพร้อมส่ง</button>
          <button type="button" class="product-sort-option" data-sort-value="latest" role="option" aria-selected="false" onclick="selectSortOption('latest', 'ล่าสุด', this)">ล่าสุด</button>
        </div>
      </div>

    </div>

    <div class="product-filter-panel-wrap" id="product-filter-panel" aria-hidden="true">
      <div class="product-filter-panel-inner">
        <div class="product-filter-bar">
      <div class="product-filter-header">
        <div>
          <p class="product-filter-eyebrow">Curated Filters</p>
        </div>
      </div>

      <div class="product-filter-layout">
        <div class="filter-panel filter-panel-price">
          <div class="filter-label-row">
            <span class="filter-title">เรทราคา</span>
          </div>
          <div class="price-range-values">
            <span id="price-min-value">79 บาท</span>
            <span id="price-max-value">2,000 บาท</span>
          </div>
          <div class="dual-range-slider">
            <div class="dual-range-base"></div>
            <div class="dual-range-highlight" id="product-price-track"></div>
            <input id="product-price-min" class="range-input range-min" type="range" min="79" max="2000" step="1" value="79" oninput="updateProductPriceFilter('min', this.value)" />
            <input id="product-price-max" class="range-input range-max" type="range" min="79" max="2000" step="1" value="2000" oninput="updateProductPriceFilter('max', this.value)" />
          </div>
          
          <div class="color-tone-filter-section">
            <div class="filter-label-row" style="margin-top: 20px; margin-bottom: 8px;">
              <span class="filter-title">โทนสีดอกไม้</span>
            </div>
            <div class="color-tone-grid" id="color-tone-flower-grid">
              <button type="button" class="color-tone-option" data-color-tone="ขาว" data-color-category="flower" onclick="toggleColorToneFilter('ขาว', 'flower')" aria-label="โทนสีขาว" style="background: #FFFFFF; border: 2px solid #e0e0e0;"></button>
              <button type="button" class="color-tone-option" data-color-tone="ชมพู" data-color-category="flower" onclick="toggleColorToneFilter('ชมพู', 'flower')" aria-label="โทนสีชมพู" style="background: #FFB6C1;"></button>
              <button type="button" class="color-tone-option" data-color-tone="แดง" data-color-category="flower" onclick="toggleColorToneFilter('แดง', 'flower')" aria-label="โทนสีแดง" style="background: #DC143C;"></button>
              <button type="button" class="color-tone-option" data-color-tone="ฟ้า" data-color-category="flower" onclick="toggleColorToneFilter('ฟ้า', 'flower')" aria-label="โทนสีฟ้า" style="background: #87CEEB;"></button>
              <button type="button" class="color-tone-option" data-color-tone="ม่วง" data-color-category="flower" onclick="toggleColorToneFilter('ม่วง', 'flower')" aria-label="โทนสีม่วง" style="background: #9370DB;"></button>
              <button type="button" class="color-tone-option" data-color-tone="ส้ม" data-color-category="flower" onclick="toggleColorToneFilter('ส้ม', 'flower')" aria-label="โทนสีส้ม" style="background: #FF8C00;"></button>
              <button type="button" class="color-tone-option" data-color-tone="เหลือง" data-color-category="flower" onclick="toggleColorToneFilter('เหลือง', 'flower')" aria-label="โทนสีเหลือง" style="background: #FFD700;"></button>
              <button type="button" class="color-tone-option" data-color-tone="เขียว" data-color-category="flower" onclick="toggleColorToneFilter('เขียว', 'flower')" aria-label="โทนสีเขียว" style="background: #32CD32;"></button>
              <button type="button" class="color-tone-option" data-color-tone="ครีม" data-color-category="flower" onclick="toggleColorToneFilter('ครีม', 'flower')" aria-label="โทนสีครีม" style="background: #FFFDD0; border: 2px solid #e6dec3;"></button>
            </div>
            
            <div class="filter-label-row" style="margin-top: 20px; margin-bottom: 8px;">
              <span class="filter-title">โทนสีกระดาษ</span>
            </div>
            <div class="color-tone-grid" id="color-tone-paper-grid">
              <button type="button" class="color-tone-option" data-color-tone="ขาว" data-color-category="paper" onclick="toggleColorToneFilter('ขาว', 'paper')" aria-label="กระดาษสีขาว" style="background: #FFFFFF; border: 2px solid #e0e0e0;"></button>
              <button type="button" class="color-tone-option" data-color-tone="ดำ" data-color-category="paper" onclick="toggleColorToneFilter('ดำ', 'paper')" aria-label="กระดาษสีดำ" style="background: #000000;"></button>
              <button type="button" class="color-tone-option" data-color-tone="น้ำตาล" data-color-category="paper" onclick="toggleColorToneFilter('น้ำตาล', 'paper')" aria-label="กระดาษสีน้ำตาล" style="background: #8B4513;"></button>
              <button type="button" class="color-tone-option" data-color-tone="ชมพู" data-color-category="paper" onclick="toggleColorToneFilter('ชมพู', 'paper')" aria-label="กระดาษสีชมพู" style="background: #FFB6C1;"></button>
              <button type="button" class="color-tone-option" data-color-tone="น้ำเงิน" data-color-category="paper" onclick="toggleColorToneFilter('น้ำเงิน', 'paper')" aria-label="กระดาษสีน้ำเงิน" style="background: #4169E1;"></button>
              <button type="button" class="color-tone-option" data-color-tone="เขียว" data-color-category="paper" onclick="toggleColorToneFilter('เขียว', 'paper')" aria-label="กระดาษสีเขียว" style="background: #32CD32;"></button>
            </div>
          </div>
        </div>

        <div class="filter-panel">
          <div class="filter-label-row">
            <span class="filter-title">ระยะเวลาจัดส่ง</span>
          </div>
          <div class="delivery-filter-grid">
            ${DELIVERY_FILTER_HTML}
          </div>
        </div>
      </div>

      <div class="product-filter-summary">
        <span id="product-results-count">กำลังโหลดสินค้า...</span>
        <span id="product-active-filter-text">สินค้าทั้งหมด • 79 บาท - 2,000 บาท • ทุกสถานะ • เรียงตามสินค้าล่าสุด</span>
      </div>
    </div>
      </div>
    </div>
  </div>

  <section class="section-three">
    <div class="product-grid" id="main-product-grid">
      ${initialProductHtml || ''}
    </div>
    <div class="product-pagination" id="product-pagination" role="navigation" aria-label="การเลื่อนหน้า"></div>
  </section>

  <!-- Footer -->
  <footer class="footer" data-reveal="fade-up">
    <div class="footer-brand" data-reveal="fade-up" data-reveal-delay="1">"Bear has flower"</div>
    <div class="footer-tagline" data-reveal="fade-up" data-reveal-delay="2">Luxury Flower Studio</div>
    <ul class="footer-links" data-reveal="fade-up" data-reveal-delay="3">
      <li><a href="#">คอลเลกชัน</a></li>
      <li><a href="/about">เกี่ยวกับเรา</a></li>
      <li><a href="/contact">ติดต่อ</a></li>
      <li><a href="#">Instagram</a></li>
    </ul>
    <p class="footer-copy" data-reveal="fade-up" data-reveal-delay="4">&copy; 2025 Bear has flower. All rights reserved.</p>
  </footer>

  <!-- Clear Notifications Modal -->
  <div id="clear-notif-modal" style="display:none; position:fixed; top:0; left:0; right:0; bottom:0; background:rgba(0,0,0,0.5); backdrop-filter:blur(5px); z-index:2000; align-items:center; justify-content:center; opacity:0; transition:opacity 0.3s ease;">
    <div style="background:#fff; width:85%; max-width:380px; border-radius:24px; padding:32px 28px; box-shadow:0 10px 40px rgba(0,0,0,0.15); text-align:center; transform:scale(0.9); transition:transform 0.3s cubic-bezier(0.175, 0.885, 0.32, 1.275);">
      <div style="width:72px; height:72px; background:#fff0f2; color:#db8a9e; border-radius:50%; display:flex; align-items:center; justify-content:center; margin:0 auto 20px; font-size:2.2rem;">
        <svg width="36" height="36" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round">
          <polyline points="3 6 5 6 21 6"></polyline>
          <path d="M19 6v14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V6m3 0V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2"></path>
          <line x1="10" y1="11" x2="10" y2="17"></line>
          <line x1="14" y1="11" x2="14" y2="17"></line>
        </svg>
      </div>
      <h2 style="font-size:1.3rem; color:#5c4738; margin-bottom:8px; font-weight:700;">ล้างประวัติการแจ้งเตือน</h2>
      <p style="font-size:0.95rem; color:#a08a8e; line-height:1.5; margin-bottom:24px;">
        คุณต้องการล้างประวัติการแจ้งเตือนทั้งหมดใช่หรือไม่?<br />
        การกระทำนี้ไม่สามารถย้อนกลับได้
      </p>
      <div style="display:flex; gap:12px;">
        <button onclick="cancelClearNotifs()" style="flex:1; padding:14px; background:#fdf5f6; color:#5c4738; border:none; border-radius:50px; font-weight:700; font-size:1rem; cursor:pointer; transition:all 0.2s;" onmouseover="this.style.background='#f0e0e2'" onmouseout="this.style.background='#fdf5f6'">ยกเลิก</button>
        <button onclick="confirmClearNotifs()" style="flex:1; padding:14px; background:#db8a9e; color:#fff; border:none; border-radius:50px; font-weight:700; font-size:1rem; cursor:pointer; box-shadow:0 6px 15px rgba(219, 138, 158, 0.25); transition:all 0.2s;" onmouseover="this.style.background='#d47a8e'" onmouseout="this.style.background='#db8a9e'">ล้างทั้งหมด</button>
      </div>
    </div>
  </div>

  <!-- Welcome Popup — always rendered, hidden by default, shown via JS when needed -->
  <div class="welcome-popup-overlay" id="welcome-popup-overlay" style="display:none;">
    <div class="welcome-popup-content" style="padding: 0; overflow: hidden; width: 95%; max-width: 650px; border-radius: 16px; background: #fff; display: flex; flex-direction: column; align-items: center;">
      <button class="welcome-close-btn" style="z-index: 10; background: rgba(255,255,255,0.8); box-shadow: 0 2px 10px rgba(0,0,0,0.1);" onclick="document.getElementById('welcome-popup-overlay').style.display='none'" aria-label="ปิด">
        <svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
          <line x1="18" y1="6" x2="6" y2="18"></line>
          <line x1="6" y1="6" x2="18" y2="18"></line>
        </svg>
      </button>
      <div style="width: 100%; position: relative;">
        <img src="/images/advert/ChatGPT Image 10 มิ.ย. 2569 21_10_52.webp" alt="Welcome Discount" loading="lazy" decoding="async" style="width: 100%; height: auto; display: block;" />
        <div style="position: absolute; bottom: 24px; left: 0; right: 0; display: flex; justify-content: center; padding: 0 24px; box-sizing: border-box;">
          <button class="welcome-claim-btn" onclick="localStorage.setItem('auto_apply_discount', 'BEAR05'); navigator.clipboard.writeText('BEAR05'); document.getElementById('welcome-popup-overlay').style.display='none'; var t=document.createElement('div'); t.className='coupon-toast'; t.innerHTML='รับคูปองสำเร็จ'; document.body.appendChild(t); setTimeout(function(){t.classList.add('show')},10); setTimeout(function(){t.classList.remove('show'); setTimeout(function(){t.remove()},400)},2500);" style="max-width: 320px; width: 100%;">
            กดรับคูปองส่วนลด
          </button>
        </div>
      </div>
    </div>
  </div>


  <style>
    /* ===== Scroll Reveal Animations ===== */
    [data-reveal] {
      opacity: 0 !important;
      transform: translateY(44px);
      transition: opacity 0.8s cubic-bezier(0.16, 1, 0.3, 1),
                  transform 0.8s cubic-bezier(0.16, 1, 0.3, 1);
      will-change: opacity, transform;
      animation: none !important;
    }
    [data-reveal="fade-up"] { transform: translateY(44px); }
    [data-reveal="fade-down"] { transform: translateY(-30px); }
    [data-reveal="fade-left"] { transform: translateX(-40px); }
    [data-reveal="fade-right"] { transform: translateX(40px); }
    [data-reveal="scale-up"] { transform: scale(0.9); }
    [data-reveal="zoom"] { transform: scale(0.88) translateY(32px); }

    [data-reveal].revealed {
      opacity: 1 !important;
      transform: translateY(0) scale(1) !important;
    }

    .product-card[data-reveal],
    .category-card[data-reveal] {
      animation: none !important;
    }

    /* Stagger delays for sibling groups */
    [data-reveal-delay="1"] { transition-delay: 0.08s; }
    [data-reveal-delay="2"] { transition-delay: 0.16s; }
    [data-reveal-delay="3"] { transition-delay: 0.24s; }
    [data-reveal-delay="4"] { transition-delay: 0.32s; }
    [data-reveal-delay="5"] { transition-delay: 0.40s; }
    [data-reveal-delay="6"] { transition-delay: 0.48s; }

    /* Reduce motion for accessibility */
    @media (prefers-reduced-motion: reduce) {
      [data-reveal] {
        opacity: 1 !important;
        transform: none !important;
        transition: none !important;
        animation: none !important;
      }
    }

    #clear-notif-modal.show {
      display: flex !important;
      opacity: 1 !important;
    }
    #clear-notif-modal.show > div {
      transform: scale(1) !important;
    }

    .welcome-popup-overlay {
      position: fixed;
      top: 0; left: 0; right: 0; bottom: 0;
      background: rgba(0,0,0,0.5);
      backdrop-filter: blur(5px);
      display: flex;
      align-items: center;
      justify-content: center;
      z-index: 9999;
      animation: fadeIn 0.3s ease;
    }
    .welcome-popup-content {
      background: #fff;
      width: 90%;
      max-width: 400px;
      border-radius: 24px;
      padding: 40px 24px 32px 24px;
      text-align: center;
      position: relative;
      box-shadow: 0 20px 50px rgba(0,0,0,0.15);
      animation: popIn 0.4s cubic-bezier(0.175, 0.885, 0.32, 1.275);
    }
    .welcome-close-btn {
      position: absolute;
      top: 16px;
      right: 16px;
      background: #fdf5f6;
      color: #db8a9e;
      border: none;
      width: 32px;
      height: 32px;
      border-radius: 50%;
      display: flex;
      align-items: center;
      justify-content: center;
      cursor: pointer;
      transition: all 0.2s;
    }
    .welcome-close-btn:hover {
      background: #db8a9e;
      color: #fff;
    }
    .welcome-icon {
      font-size: 3.5rem;
      margin-bottom: 16px;
      line-height: 1;
    }
    .discount-code-box {
      background: #fdf5f6;
      border: 2px dashed #db8a9e;
      padding: 12px;
      border-radius: 16px;
      margin-bottom: 16px;
    }
    .code-text {
      font-size: 1.8rem;
      font-weight: 800;
      color: #db8a9e;
      letter-spacing: 2px;
    }
    .discount-desc {
      font-size: 0.85rem !important;
      margin-bottom: 24px !important;
    }
    .welcome-claim-btn {
      width: 100%;
      padding: 16px;
      background: #FCF4EF;
      color: #934F35;
      border: none;
      border-radius: 50px;
      font-size: 1.1rem;
      font-weight: 700;
      font-family: 'Noto Sans Thai', sans-serif;
      cursor: pointer;
      box-shadow: 0 8px 20px rgba(147, 79, 53, 0.15);
      transition: transform 0.2s;
    }
    .welcome-claim-btn:active {
      transform: translateY(2px);
    }
    @keyframes popIn {
      0% { opacity: 0; transform: scale(0.8); }
      100% { opacity: 1; transform: scale(1); }
    }
    .coupon-toast {
      position: fixed;
      bottom: 40px;
      left: 50%;
      transform: translateX(-50%) translateY(30px);
      background: #fff;
      color: #934F35;
      font-family: 'Noto Sans Thai', sans-serif;
      font-size: 0.95rem;
      font-weight: 700;
      padding: 14px 28px;
      border-radius: 50px;
      box-shadow: 0 8px 30px rgba(0,0,0,0.12);
      z-index: 99999;
      opacity: 0;
      transition: opacity 0.35s ease, transform 0.35s ease;
      pointer-events: none;
      white-space: nowrap;
    }
    .coupon-toast.show {
      opacity: 1;
      transform: translateX(-50%) translateY(0);
    }
  </style>

  ` }} />
      <HeroStoreClosedNotice />
    </>
  );
}

import { auth, db } from '@/lib/firebase';
import { doc, setDoc } from 'firebase/firestore';

export type CompactLikedItem = {
  id: string;
  name: string;
  price: number;
};

export type CompactCartItem = {
  id: string;
  name: string;
  price: number;
  qty: number;
  type?: string;
  details?: string;
  presetId?: string | null;
  readyToShip?: boolean;
  stockQuantity?: number;
  coverImage?: string;
  config?: Record<string, any> | null;
};

function sanitizeImageUrl(url: any): string | undefined {
  if (typeof url !== 'string' || !url.trim()) return undefined;
  if (url.startsWith('data:')) return undefined; // Never store base64 in Firestore user doc
  return url;
}

function sanitizeConfig(config: any): Record<string, any> | null {
  if (!config || typeof config !== 'object') return null;
  const cleaned: Record<string, any> = {};
  for (const [k, v] of Object.entries(config)) {
    if (typeof v === 'string' && v.startsWith('data:')) continue;
    cleaned[k] = v;
  }
  return cleaned;
}

export function toCompactLikedItems(items: any[]): CompactLikedItem[] {
  if (!Array.isArray(items)) return [];
  const seen = new Set<string>();
  const result: CompactLikedItem[] = [];
  for (const item of items) {
    if (!item || (!item.id && !item.name)) continue;
    const id = String(item.id || '');
    if (id && seen.has(id)) continue;
    if (id) seen.add(id);
    result.push({
      id,
      name: String(item.name || 'สินค้า'),
      price: Number(item.price || 0),
    });
    if (result.length >= 50) break;
  }
  return result;
}

export function toCompactCartItems(items: any[]): CompactCartItem[] {
  if (!Array.isArray(items)) return [];
  const seen = new Set<string>();
  const result: CompactCartItem[] = [];
  for (const item of items) {
    if (!item || (!item.id && !item.name)) continue;
    const id = String(item.id || '');
    if (id && seen.has(id)) continue;
    if (id) seen.add(id);
    const compact: CompactCartItem = {
      id,
      name: String(item.name || 'สินค้า'),
      price: Number(item.price || 0),
      qty: Math.max(1, Number(item.qty || 1)),
    };
    if (item.type) compact.type = String(item.type);
    if (item.details) compact.details = String(item.details);
    if (item.presetId !== undefined) compact.presetId = item.presetId || null;
    if (typeof item.readyToShip === 'boolean') compact.readyToShip = item.readyToShip;
    if (typeof item.stockQuantity === 'number') compact.stockQuantity = item.stockQuantity;
    const safeCover = sanitizeImageUrl(item.coverImage);
    if (safeCover) compact.coverImage = safeCover;
    const safeConfig = sanitizeConfig(item.config);
    if (safeConfig) compact.config = safeConfig;
    result.push(compact);
    if (result.length >= 50) break;
  }
  return result;
}

export function mergeItemsById<T extends { id?: string }>(primary: T[], secondary: T[]): T[] {
  const map = new Map<string, T>();
  const withoutId: T[] = [];
  for (const item of [...secondary, ...primary]) {
    if (!item) continue;
    const id = String(item.id || '');
    if (id) {
      map.set(id, item);
    } else {
      withoutId.push(item);
    }
  }
  return [...Array.from(map.values()), ...withoutId].slice(0, 50);
}

export async function syncUserLikedItems(rawItems?: any[]) {
  try {
    const uid = auth.currentUser?.uid;
    if (!uid) return;
    let items = rawItems;
    if (!items && typeof window !== 'undefined') {
      items = JSON.parse(localStorage.getItem('bear_flower_wishlist') || '[]');
    }
    const likedItems = toCompactLikedItems(items || []);
    await setDoc(
      doc(db, 'users', uid),
      { likedItems, likedUpdatedAt: new Date().toISOString() },
      { merge: true }
    );
  } catch (err) {
    console.warn('Could not sync likedItems:', err);
  }
}

export async function syncUserCartItems(rawItems?: any[]) {
  try {
    const uid = auth.currentUser?.uid;
    if (!uid) return;
    let items = rawItems;
    if (!items && typeof window !== 'undefined') {
      items = JSON.parse(localStorage.getItem('bear_flower_cart') || '[]');
    }
    const cartItems = toCompactCartItems(items || []);
    await setDoc(
      doc(db, 'users', uid),
      { cartItems, cartUpdatedAt: new Date().toISOString() },
      { merge: true }
    );
  } catch (err) {
    console.warn('Could not sync cartItems:', err);
  }
}

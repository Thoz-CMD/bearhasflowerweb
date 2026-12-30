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
};

export function toCompactLikedItems(items: any[]): CompactLikedItem[] {
  if (!Array.isArray(items)) return [];
  return items
    .filter((item) => item && (item.id || item.name))
    .slice(0, 50)
    .map((item) => ({
      id: String(item.id || ''),
      name: String(item.name || 'สินค้า'),
      price: Number(item.price || 0),
    }));
}

export function toCompactCartItems(items: any[]): CompactCartItem[] {
  if (!Array.isArray(items)) return [];
  return items
    .filter((item) => item && (item.id || item.name))
    .slice(0, 50)
    .map((item) => ({
      id: String(item.id || ''),
      name: String(item.name || 'สินค้า'),
      price: Number(item.price || 0),
      qty: Math.max(1, Number(item.qty || 1)),
    }));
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

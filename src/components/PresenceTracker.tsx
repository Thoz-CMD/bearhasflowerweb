'use client';

import { useEffect } from 'react';
import { db, auth } from '@/lib/firebase';
import { doc, getDoc, setDoc, deleteDoc, collection, query, where, onSnapshot } from 'firebase/firestore';
import type { User } from 'firebase/auth';
import { onAuthStateChanged } from 'firebase/auth';
import { toCompactLikedItems, toCompactCartItems, mergeItemsById } from '@/lib/userActivity';

export default function PresenceTracker() {
  useEffect(() => {
    if (typeof window === 'undefined') return;

    // 1. Get or generate a unique Session ID for this tab session
    let sessionId = sessionStorage.getItem('visitor_session_id');
    if (!sessionId) {
      sessionId = 'sess_' + Math.random().toString(36).substring(2, 15) + '_' + Date.now();
      sessionStorage.setItem('visitor_session_id', sessionId);
    }

    let currentUser: User | null = null;

    const upsertUserDoc = async () => {
      if (!currentUser?.uid) return;
      try {
        const userRef = doc(db, 'users', currentUser.uid);
        let localWishlist: any[] = [];
        let localCart: any[] = [];
        try {
          localWishlist = JSON.parse(localStorage.getItem('bear_flower_wishlist') || '[]');
        } catch {}
        try {
          localCart = JSON.parse(localStorage.getItem('bear_flower_cart') || '[]');
        } catch {}

        let remoteWishlist: any[] = [];
        let remoteCart: any[] = [];
        try {
          const snap = await getDoc(userRef);
          if (snap.exists()) {
            const data = snap.data();
            if (Array.isArray(data?.likedItems)) remoteWishlist = data.likedItems;
            if (Array.isArray(data?.cartItems)) remoteCart = data.cartItems;
          }
        } catch (readErr) {
          console.warn('User read error:', readErr);
        }

        const mergedWishlist = toCompactLikedItems(mergeItemsById(localWishlist, remoteWishlist));
        const mergedCart = toCompactCartItems(mergeItemsById(localCart, remoteCart));

        // Update localStorage if remote had items missing locally
        try {
          const localWishStr = JSON.stringify(localWishlist);
          const mergedWishStr = JSON.stringify(mergedWishlist);
          if (localWishStr !== mergedWishStr) {
            localStorage.setItem('bear_flower_wishlist', mergedWishStr);
            window.dispatchEvent(new CustomEvent('bearhasflower-wishlist-updated', { detail: mergedWishlist }));
          }
        } catch {}

        try {
          const localCartStr = JSON.stringify(localCart);
          const mergedCartStr = JSON.stringify(mergedCart);
          if (mergedCart.length > localCart.length || (remoteCart.length > 0 && localCart.length === 0)) {
            localStorage.setItem('bear_flower_cart', mergedCartStr);
            window.dispatchEvent(new CustomEvent('bearhasflower-cart-updated', { detail: mergedCart }));
          }
        } catch {}

        await setDoc(
          userRef,
          {
            uid: currentUser.uid,
            email: currentUser.email || null,
            displayName: currentUser.displayName || currentUser.phoneNumber || null,
            provider: currentUser.providerData?.[0]?.providerId || null,
            likedItems: mergedWishlist,
            cartItems: mergedCart,
            lastLoginAt: new Date().toISOString(),
          },
          { merge: true }
        );
      } catch (err) {
        console.warn('User upsert error:', err);
      }
    };

    let unsubscribeNotif: (() => void) | null = null;

    const setupNotificationListener = (user: User | null) => {
      if (unsubscribeNotif) {
        unsubscribeNotif();
        unsubscribeNotif = null;
      }

      if (!user) return;

      const q = query(
        collection(db, 'notifications'),
        where('userId', '==', user.uid)
      );

      unsubscribeNotif = onSnapshot(q, (snapshot) => {
        const allNotifs = snapshot.docs.map(docSnap => ({
          id: docSnap.id,
          ...docSnap.data()
        })).sort((a: any, b: any) => {
          const tA = a.createdAt?.toMillis ? a.createdAt.toMillis() : 0;
          const tB = b.createdAt?.toMillis ? b.createdAt.toMillis() : 0;
          return tB - tA;
        });
        
        // Dispatch event for UI to update notification bell
        if (typeof window !== 'undefined') {
          window.dispatchEvent(new CustomEvent('bearhasflower-notifs', { 
            detail: allNotifs 
          }));
        }
      });
    };

    // Track Auth state changes to associate session with logged-in user
    const unsubscribeAuth = onAuthStateChanged(auth, (user) => {
      currentUser = user;
      // Trigger update immediately when auth state changes
      upsertUserDoc();
      updatePresence();
      setupNotificationListener(user);
    });

    // 2. Define presence update function
    const updatePresence = async () => {
      // Firestore rules require authentication for presence writes.
      if (!currentUser?.uid) return;
      try {
        const presenceRef = doc(db, 'presence', sessionId);
        await setDoc(presenceRef, {
          sessionId: sessionId,
          uid: currentUser ? currentUser.uid : null,
          email: currentUser ? (currentUser.email || null) : null,
          displayName: currentUser
            ? (currentUser.displayName || currentUser.phoneNumber || (currentUser.email ? currentUser.email.split('@')[0] : 'User'))
            : 'Guest',
          lastSeen: new Date().toISOString(),
          isRegistered: currentUser ? true : false,
        }, { merge: true });
      } catch (err) {
        // Silent catch to prevent console noise for public permissions
        console.warn('Presence update error:', err);
      }
    };

    // 3. Set up periodic heartbeat (every 30 seconds)
    updatePresence();
    const interval = setInterval(updatePresence, 30000);

    // 4. Cleanup on unmount (tab closed or navigated away)
    const cleanupPresence = async () => {
      if (!currentUser?.uid) return;
      try {
        const presenceRef = doc(db, 'presence', sessionId);
        await deleteDoc(presenceRef);
      } catch (err) {
        console.warn('Presence cleanup error:', err);
      }
    };

    // Handle standard React component unmount
    return () => {
      clearInterval(interval);
      unsubscribeAuth();
      if (unsubscribeNotif) {
        unsubscribeNotif();
      }
      cleanupPresence();
    };
  }, []);

  return null; // This component doesn't render any visible UI
}

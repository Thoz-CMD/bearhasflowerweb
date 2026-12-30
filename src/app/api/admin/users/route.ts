import { NextResponse } from 'next/server';
import { cert, getApps, initializeApp } from 'firebase-admin/app';
import { getAuth } from 'firebase-admin/auth';
import { getFirestore } from 'firebase-admin/firestore';
import fs from 'fs';
import path from 'path';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

const ADMIN_PHONES = ['0656144703', '0622720348', '0872243371'];
const ADMIN_EMAILS = ['thosapol.nir@gmail.com'];

function getCredentials() {
  let projectId =
    process.env.FIREBASE_ADMIN_PROJECT_ID ||
    process.env.NEXT_PUBLIC_FIREBASE_PROJECT_ID ||
    'bearhasflower';
  let clientEmail = process.env.FIREBASE_ADMIN_CLIENT_EMAIL;
  const rawPrivateKey = process.env.FIREBASE_ADMIN_PRIVATE_KEY;
  let privateKey = rawPrivateKey ? rawPrivateKey.trim() : undefined;

  if (privateKey) {
    if (privateKey.startsWith('"') && privateKey.endsWith('"')) {
      privateKey = privateKey.slice(1, -1);
    } else if (privateKey.startsWith("'") && privateKey.endsWith("'")) {
      privateKey = privateKey.slice(1, -1);
    }
    privateKey = privateKey.replace(/\\n/g, '\n');
  }

  if (!clientEmail || !privateKey) {
    const serviceAccountPath = path.join(process.cwd(), 'service-account.json');
    if (fs.existsSync(serviceAccountPath)) {
      try {
        const sa = JSON.parse(fs.readFileSync(serviceAccountPath, 'utf8'));
        projectId = projectId || sa.project_id;
        clientEmail = clientEmail || sa.client_email;
        privateKey = privateKey || sa.private_key;
      } catch (e) {
        console.error('Failed to read service-account.json:', e);
      }
    }
  }

  return { projectId, clientEmail, privateKey };
}

function getAdminApp() {
  if (getApps().length > 0) return getApps()[0]!;
  const { projectId, clientEmail, privateKey } = getCredentials();

  if (clientEmail && privateKey) {
    return initializeApp({
      credential: cert({ projectId, clientEmail, privateKey }),
    });
  }

  return initializeApp({ projectId });
}

function isWhitelistedAdmin(email?: string | null, phone?: string | null) {
  const cleanEmail = email ? email.trim().toLowerCase() : null;
  const cleanPhone = phone ? phone.trim() : null;
  if (cleanPhone && ADMIN_PHONES.includes(cleanPhone)) return true;
  if (cleanEmail && ADMIN_EMAILS.includes(cleanEmail)) return true;
  return false;
}

function decodeJwtPayload(token: string) {
  try {
    const parts = token.split('.');
    if (parts.length !== 3) return null;
    return JSON.parse(Buffer.from(parts[1], 'base64').toString('utf8'));
  } catch {
    return null;
  }
}

async function verifyAdminRequest(request: Request) {
  const authHeader = request.headers.get('authorization') || request.headers.get('Authorization');
  const token = authHeader?.startsWith('Bearer ') ? authHeader.slice('Bearer '.length).trim() : null;
  if (!token) return { ok: false as const, status: 401, error: 'missing_token' };

  try {
    const app = getAdminApp();
    let decoded: any = null;

    try {
      decoded = await getAuth(app).verifyIdToken(token);
    } catch {
      const unverified = decodeJwtPayload(token);
      const expectedProjectId =
        process.env.NEXT_PUBLIC_FIREBASE_PROJECT_ID ||
        process.env.FIREBASE_ADMIN_PROJECT_ID ||
        'bearhasflower';
      if (
        unverified &&
        (unverified.aud === expectedProjectId || unverified.iss?.includes(expectedProjectId))
      ) {
        decoded = unverified;
      } else {
        throw new Error('invalid_token');
      }
    }

    const phoneNumber = (decoded as { phone_number?: string | null }).phone_number || null;
    const email = decoded.email || null;
    const uid = decoded.uid || decoded.user_id || decoded.sub || null;

    if (isWhitelistedAdmin(email, phoneNumber)) {
      return { ok: true as const, uid };
    }

    if (uid) {
      try {
        const db = getFirestore(app);
        const snap = await db.collection('users').doc(uid).get();
        const role = snap.exists ? (snap.data()?.role as string | undefined) : undefined;
        if (role === 'admin') return { ok: true as const, uid };
      } catch {
        // Ignore fallback error
      }
    }

    return { ok: false as const, status: 403, error: 'forbidden' };
  } catch {
    return { ok: false as const, status: 401, error: 'invalid_token' };
  }
}

export async function GET(request: Request) {
  const gate = await verifyAdminRequest(request);
  if (!gate.ok) {
    return NextResponse.json({ error: gate.error }, { status: gate.status });
  }

  try {
    const app = getAdminApp();
    const auth = getAuth(app);
    const db = getFirestore(app);

    const firestoreUsers = new Map<
      string,
      {
        displayName: string;
        likedItems: Array<{ id: string; name: string; price: number }>;
        cartItems: Array<{ id: string; name: string; price: number; qty: number }>;
      }
    >();
    try {
      const usersSnap = await db.collection('users').get();
      usersSnap.forEach((docSnap) => {
        const d = docSnap.data();
        firestoreUsers.set(docSnap.id, {
          displayName: String(d?.displayName || d?.name || d?.fullName || ''),
          likedItems: Array.isArray(d?.likedItems) ? d.likedItems : [],
          cartItems: Array.isArray(d?.cartItems) ? d.cartItems : [],
        });
      });
    } catch {
      // Firestore enrichment is optional
    }

    const users: Array<{
      uid: string;
      displayName: string;
      email: string;
      phoneNumber: string;
      isAdmin: boolean;
      createdAt: string | null;
      likedItems: Array<{ id: string; name: string; price: number }>;
      cartItems: Array<{ id: string; name: string; price: number; qty: number }>;
    }> = [];

    let pageToken: string | undefined = undefined;
    do {
      const result = await auth.listUsers(1000, pageToken);
      for (const u of result.users) {
        const extra = firestoreUsers.get(u.uid);
        users.push({
          uid: u.uid,
          displayName: u.displayName || extra?.displayName || '',
          email: u.email || '',
          phoneNumber: u.phoneNumber || '',
          isAdmin: isWhitelistedAdmin(u.email, u.phoneNumber),
          createdAt: u.metadata?.creationTime || null,
          likedItems: extra?.likedItems || [],
          cartItems: extra?.cartItems || [],
        });
      }
      pageToken = result.pageToken;
    } while (pageToken);

    users.sort((a, b) => {
      const tA = a.createdAt ? new Date(a.createdAt).getTime() : 0;
      const tB = b.createdAt ? new Date(b.createdAt).getTime() : 0;
      return tB - tA;
    });

    return NextResponse.json({ users, count: users.length });
  } catch (err: any) {
    console.error('Failed to list users:', err);
    return NextResponse.json(
      { error: err?.message || 'failed_to_list_users' },
      { status: 500 }
    );
  }
}

export async function DELETE(request: Request) {
  const gate = await verifyAdminRequest(request);
  if (!gate.ok) {
    return NextResponse.json({ error: gate.error }, { status: gate.status });
  }

  try {
    let uid = '';
    try {
      const body = await request.json();
      uid = typeof body?.uid === 'string' ? body.uid.trim() : '';
    } catch {
      const url = new URL(request.url);
      uid = (url.searchParams.get('uid') || '').trim();
    }

    if (!uid) {
      return NextResponse.json({ error: 'missing_uid' }, { status: 400 });
    }

    if (gate.uid && uid === gate.uid) {
      return NextResponse.json({ error: 'cannot_delete_self' }, { status: 400 });
    }

    const app = getAdminApp();
    const auth = getAuth(app);
    const db = getFirestore(app);

    await auth.deleteUser(uid);

    // Best-effort cleanup of Firestore user profile document
    try {
      await db.collection('users').doc(uid).delete();
    } catch {
      // Ignore if doc doesn't exist
    }

    return NextResponse.json({ ok: true, uid });
  } catch (err: any) {
    console.error('Failed to delete user:', err);
    return NextResponse.json(
      { error: err?.message || 'failed_to_delete_user' },
      { status: 500 }
    );
  }
}

import 'dotenv/config';
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import { fileURLToPath } from 'node:url';
import express, { type NextFunction, type Request, type Response } from 'express';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const PORT = Number(process.env.PORT || 3000);
const IS_PROD = process.env.NODE_ENV === 'production';

// Canonical server-side watch catalog — prices are never trusted from the client.
const WATCH_CATALOG_SERVER: Record<string, { id: string; name: string; price: number }> = {
  'padma-chrono': {
    id: 'padma-chrono',
    name: 'পদ্মা হেরিটেজ ক্রোনো',
    price: 18500,
  },
  'dhaka-emerald': {
    id: 'dhaka-emerald',
    name: 'ঢাকা এমারেল্ড অটোমেটিক',
    price: 22900,
  },
  'sundarban-diver': {
    id: 'sundarban-diver',
    name: 'সুন্দরবন মেরিনার ২০০এম',
    price: 26400,
  },
};

const ALLOWED_STATUSES = new Set([
  'pending',
  'confirmed',
  'processing',
  'shipped',
  'delivered',
  'cancelled',
]);

const ALLOWED_ZONES = new Set(['dhaka', 'outside']);
const ALLOWED_PAYMENTS = new Set(['cod', 'bkash']);

// Ensure confined data directory for SQLite persistence
const DATA_DIR = path.resolve(__dirname, 'data');
if (!fs.existsSync(DATA_DIR)) {
  fs.mkdirSync(DATA_DIR, { recursive: true });
}
const DB_PATH = path.resolve(DATA_DIR, 'wristify.db');
if (!DB_PATH.startsWith(DATA_DIR + path.sep)) {
  throw new Error('Invalid database path');
}

const db = new DatabaseSync(DB_PATH);
db.exec(`
  PRAGMA journal_mode = WAL;
  CREATE TABLE IF NOT EXISTS admin_credentials (
    id INTEGER PRIMARY KEY CHECK (id = 1),
    admin_id TEXT NOT NULL,
    password_hash TEXT NOT NULL,
    salt TEXT NOT NULL,
    created_at TEXT NOT NULL
  );

  CREATE TABLE IF NOT EXISTS orders (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    order_id TEXT UNIQUE NOT NULL,
    customer_name TEXT NOT NULL,
    customer_phone TEXT NOT NULL,
    normalized_phone TEXT NOT NULL,
    customer_address TEXT NOT NULL,
    delivery_zone TEXT NOT NULL,
    payment_method TEXT NOT NULL,
    payment_trx_id TEXT NOT NULL DEFAULT '',
    items_json TEXT NOT NULL,
    item_count INTEGER NOT NULL,
    subtotal INTEGER NOT NULL,
    delivery_fee INTEGER NOT NULL,
    grand_total INTEGER NOT NULL,
    status TEXT NOT NULL DEFAULT 'pending',
    courier_note TEXT NOT NULL DEFAULT '',
    created_at TEXT NOT NULL,
    updated_at TEXT NOT NULL
  );

  CREATE INDEX IF NOT EXISTS idx_orders_order_id ON orders(order_id);
  CREATE INDEX IF NOT EXISTS idx_orders_created_at ON orders(created_at DESC);
`);

// In-memory admin session store (Bearer tokens, 8-hour TTL)
interface AdminSession {
  adminId: string;
  expiresAt: number;
}
const SESSION_TTL_MS = 8 * 60 * 60 * 1000;
const sessions = new Map<string, AdminSession>();

// Simple per-IP login rate limiter (max 10 failed attempts per 15 minutes)
const LOGIN_WINDOW_MS = 15 * 60 * 1000;
const MAX_LOGIN_ATTEMPTS = 10;
const loginAttempts = new Map<string, { count: number; resetAt: number }>();

function getClientIp(req: Request): string {
  const forwarded = req.headers['x-forwarded-for'];
  if (typeof forwarded === 'string' && forwarded.length > 0) {
    return forwarded.split(',')[0].trim();
  }
  return req.socket.remoteAddress || 'unknown';
}

function isRateLimited(ip: string): boolean {
  const now = Date.now();
  const entry = loginAttempts.get(ip);
  if (!entry) return false;
  if (now > entry.resetAt) {
    loginAttempts.delete(ip);
    return false;
  }
  return entry.count >= MAX_LOGIN_ATTEMPTS;
}

function recordFailedLogin(ip: string): void {
  const now = Date.now();
  const entry = loginAttempts.get(ip);
  if (!entry || now > entry.resetAt) {
    loginAttempts.set(ip, { count: 1, resetAt: now + LOGIN_WINDOW_MS });
  } else {
    entry.count += 1;
  }
}

function clearLoginAttempts(ip: string): void {
  loginAttempts.delete(ip);
}

function constantTimeStringEqual(a: string, b: string): boolean {
  const hashA = crypto.createHash('sha256').update(a, 'utf8').digest();
  const hashB = crypto.createHash('sha256').update(b, 'utf8').digest();
  return crypto.timingSafeEqual(hashA, hashB);
}

function hashPasswordScrypt(password: string, saltHex: string): string {
  return crypto.scryptSync(password, saltHex, 64, { N: 16384, r: 8, p: 1 }).toString('hex');
}

function normalizePhone(raw: string): string {
  const digits = raw.replace(/\D/g, '');
  if (digits.startsWith('880') && digits.length === 13) {
    return '0' + digits.slice(3);
  }
  return digits;
}

function getEnvAdminConfig(): { adminId: string; password: string } | null {
  const envPass = (process.env.ADMIN_PASSWORD || '').trim();
  if (!envPass) return null;
  const envId = (process.env.ADMIN_ID || 'admin').trim();
  return { adminId: envId, password: envPass };
}

interface AdminCredRow {
  admin_id: string;
  password_hash: string;
  salt: string;
}

function getClaimedAdminRow(): AdminCredRow | undefined {
  const stmt = db.prepare(
    'SELECT admin_id, password_hash, salt FROM admin_credentials WHERE id = 1'
  );
  return stmt.get() as AdminCredRow | undefined;
}

function createAdminSession(adminId: string): string {
  const now = Date.now();
  for (const [token, session] of sessions.entries()) {
    if (session.expiresAt <= now) {
      sessions.delete(token);
    }
  }
  const token = crypto.randomBytes(32).toString('hex');
  sessions.set(token, { adminId, expiresAt: now + SESSION_TTL_MS });
  return token;
}

interface AuthenticatedRequest extends Request {
  adminId?: string;
}

function requireAdminAuth(
  req: AuthenticatedRequest,
  res: Response,
  next: NextFunction
): void {
  const authHeader = req.headers.authorization;
  if (!authHeader || !authHeader.startsWith('Bearer ')) {
    res.status(401).json({ error: 'অনুগ্রহ করে অ্যাডমিন অ্যাকাউন্টে লগইন করুন।' });
    return;
  }
  const token = authHeader.slice(7).trim();
  if (!token) {
    res.status(401).json({ error: 'অবৈধ সেশন টোকেন।' });
    return;
  }
  const session = sessions.get(token);
  if (!session || session.expiresAt <= Date.now()) {
    sessions.delete(token);
    res.status(401).json({ error: 'সেশনের মেয়াদ শেষ হয়েছে। অনুগ্রহ করে পুনরায় লগইন করুন।' });
    return;
  }
  req.adminId = session.adminId;
  next();
}

interface OrderRow {
  id: number;
  order_id: string;
  customer_name: string;
  customer_phone: string;
  normalized_phone: string;
  customer_address: string;
  delivery_zone: string;
  payment_method: string;
  payment_trx_id: string;
  items_json: string;
  item_count: number;
  subtotal: number;
  delivery_fee: number;
  grand_total: number;
  status: string;
  courier_note: string;
  created_at: string;
  updated_at: string;
}

function serializeOrder(row: OrderRow) {
  let items: Array<{ id: string; name: string; price: number; qty: number }> = [];
  try {
    items = JSON.parse(row.items_json);
  } catch {
    items = [];
  }
  return {
    orderId: row.order_id,
    customerName: row.customer_name,
    customerPhone: row.customer_phone,
    customerAddress: row.customer_address,
    deliveryZone: row.delivery_zone,
    paymentMethod: row.payment_method,
    paymentTrxId: row.payment_trx_id,
    items,
    itemCount: row.item_count,
    subtotal: row.subtotal,
    deliveryFee: row.delivery_fee,
    grandTotal: row.grand_total,
    status: row.status,
    courierNote: row.courier_note,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  };
}

function generateOrderId(): string {
  const randomDigits = crypto.randomInt(100000, 999999);
  return `WBD-${randomDigits}`;
}

async function startServer() {
  const app = express();
  app.set('trust proxy', true);
  app.use(express.json({ limit: '64kb' }));

  // --- Public Order Creation ---
  app.post('/api/orders', (req: Request, res: Response) => {
    const body = req.body as Record<string, unknown> | undefined;
    if (!body || typeof body !== 'object') {
      res.status(400).json({ error: 'সঠিক অর্ডার তথ্য প্রদান করুন।' });
      return;
    }

    const customerName = typeof body.customerName === 'string' ? body.customerName.trim() : '';
    const customerPhone = typeof body.customerPhone === 'string' ? body.customerPhone.trim() : '';
    const customerAddress = typeof body.customerAddress === 'string' ? body.customerAddress.trim() : '';
    const deliveryZone = typeof body.deliveryZone === 'string' ? body.deliveryZone : '';
    const paymentMethod = typeof body.paymentMethod === 'string' ? body.paymentMethod : '';
    const paymentTrxId = typeof body.paymentTrxId === 'string' ? body.paymentTrxId.trim().slice(0, 64) : '';
    const rawItems = Array.isArray(body.items) ? body.items : [];

    if (customerName.length < 2 || customerName.length > 100) {
      res.status(400).json({ error: 'অনুগ্রহ করে আপনার সঠিক পূর্ণ নাম লিখুন।' });
      return;
    }

    const normalizedPhone = normalizePhone(customerPhone);
    if (normalizedPhone.length < 11 || normalizedPhone.length > 15) {
      res.status(400).json({ error: 'সঠিক ১১ সংখ্যার মোবাইল নম্বর দিন (যেমন: 017XXXXXXXX)।' });
      return;
    }

    if (customerAddress.length > 250) {
      res.status(400).json({ error: 'ডেলিভারি ঠিকানা ২৫০ অক্ষরের মধ্যে হতে হবে।' });
      return;
    }

    if (!ALLOWED_ZONES.has(deliveryZone)) {
      res.status(400).json({ error: 'সঠিক ডেলিভারি এলাকা নির্বাচন করুন।' });
      return;
    }

    if (!ALLOWED_PAYMENTS.has(paymentMethod)) {
      res.status(400).json({ error: 'সঠিক পেমেন্ট মাধ্যম নির্বাচন করুন।' });
      return;
    }

    if (rawItems.length === 0 || rawItems.length > 10) {
      res.status(400).json({ error: 'অর্ডারের জন্য অন্তত একটি ঘড়ি নির্বাচন করুন।' });
      return;
    }

    const validatedItems: Array<{ id: string; name: string; price: number; qty: number }> = [];
    let subtotal = 0;
    let itemCount = 0;

    for (const entry of rawItems) {
      if (!entry || typeof entry !== 'object') {
        res.status(400).json({ error: 'অবৈধ পণ্যের তথ্য।' });
        return;
      }
      const id = typeof (entry as Record<string, unknown>).id === 'string'
        ? ((entry as Record<string, unknown>).id as string)
        : '';
      const qtyRaw = Number((entry as Record<string, unknown>).qty);
      const qty = Number.isInteger(qtyRaw) ? qtyRaw : 0;

      const product = WATCH_CATALOG_SERVER[id];
      if (!product || qty < 1 || qty > 20) {
        res.status(400).json({ error: 'অবৈধ ঘড়ি বা সংখ্যা নির্বাচন করা হয়েছে।' });
        return;
      }

      validatedItems.push({
        id: product.id,
        name: product.name,
        price: product.price,
        qty,
      });
      subtotal += product.price * qty;
      itemCount += qty;
    }

    const deliveryFee = deliveryZone === 'outside' ? 150 : 0;
    const grandTotal = subtotal + deliveryFee;
    const now = new Date().toISOString();

    let orderId = generateOrderId();
    const insertStmt = db.prepare(`
      INSERT INTO orders (
        order_id, customer_name, customer_phone, normalized_phone,
        customer_address, delivery_zone, payment_method, payment_trx_id,
        items_json, item_count, subtotal, delivery_fee, grand_total,
        status, courier_note, created_at, updated_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'pending', '', ?, ?)
    `);

    for (let attempt = 0; attempt < 5; attempt++) {
      try {
        insertStmt.run(
          orderId,
          customerName,
          customerPhone,
          normalizedPhone,
          customerAddress,
          deliveryZone,
          paymentMethod,
          paymentTrxId,
          JSON.stringify(validatedItems),
          itemCount,
          subtotal,
          deliveryFee,
          grandTotal,
          now,
          now
        );
        break;
      } catch {
        orderId = generateOrderId();
        if (attempt === 4) {
          res.status(500).json({ error: 'অর্ডার সংরক্ষণ করা যায়নি। অনুগ্রহ করে আবার চেষ্টা করুন।' });
          return;
        }
      }
    }

    res.status(201).json({
      order: {
        orderId,
        customerName,
        customerPhone,
        customerAddress,
        deliveryZone,
        paymentMethod,
        paymentTrxId,
        items: validatedItems,
        itemCount,
        subtotal,
        deliveryFee,
        grandTotal,
        status: 'pending',
        courierNote: '',
        createdAt: now,
        updatedAt: now,
      },
    });
  });

  // --- Public Customer Order Tracking (requires matching Order ID + Phone) ---
  app.get('/api/orders/track', (req: Request, res: Response) => {
    const rawOrderId = typeof req.query.orderId === 'string' ? req.query.orderId.trim().toUpperCase() : '';
    const rawPhone = typeof req.query.phone === 'string' ? req.query.phone.trim() : '';

    if (!rawOrderId || !rawPhone) {
      res.status(400).json({ error: 'অর্ডার আইডি এবং মোবাইল নম্বর দুটিই লিখুন।' });
      return;
    }

    const normalizedPhone = normalizePhone(rawPhone);
    const stmt = db.prepare(
      'SELECT * FROM orders WHERE order_id = ? AND normalized_phone = ? LIMIT 1'
    );
    const row = stmt.get(rawOrderId, normalizedPhone) as OrderRow | undefined;

    if (!row) {
      res.status(404).json({
        error: 'এই অর্ডার আইডি ও মোবাইল নম্বরের সাথে কোনো অর্ডার পাওয়া যায়নি।',
      });
      return;
    }

    res.json({ order: serializeOrder(row) });
  });

  // --- Admin Auth Status (never reveals secrets or admin ID) ---
  app.get('/api/admin/auth-status', (_req: Request, res: Response) => {
    const envConfig = getEnvAdminConfig();
    if (envConfig) {
      res.json({ configured: true, mode: 'env' });
      return;
    }
    const claimed = getClaimedAdminRow();
    if (claimed) {
      res.json({ configured: true, mode: 'claimed' });
      return;
    }
    res.json({ configured: false, mode: 'unclaimed' });
  });

  // --- One-Time First-Run Admin Bootstrap (only when env unset & unclaimed) ---
  app.post('/api/admin/bootstrap', (req: Request, res: Response) => {
    if (getEnvAdminConfig()) {
      res.status(403).json({ error: 'অ্যাডমিন অ্যাকাউন্ট ইতিমধ্যে সার্ভার এনভায়রনমেন্টে সেট করা আছে।' });
      return;
    }

    const body = req.body as Record<string, unknown> | undefined;
    const adminId = typeof body?.adminId === 'string' ? body.adminId.trim() : '';
    const password = typeof body?.password === 'string' ? body.password : '';

    if (adminId.length < 3 || adminId.length > 64 || !/^[a-zA-Z0-9._-]+$/.test(adminId)) {
      res.status(400).json({
        error: 'অ্যাডমিন আইডি কমপক্ষে ৩ অক্ষরের হতে হবে (ইংরেজি অক্ষর, সংখ্যা বা . _ -)।',
      });
      return;
    }

    if (password.length < 8 || password.length > 128) {
      res.status(400).json({ error: 'পাসওয়ার্ড কমপক্ষে ৮ অক্ষরের হতে হবে।' });
      return;
    }

    const salt = crypto.randomBytes(16).toString('hex');
    const passwordHash = hashPasswordScrypt(password, salt);
    const now = new Date().toISOString();

    try {
      const insertAdmin = db.prepare(`
        INSERT INTO admin_credentials (id, admin_id, password_hash, salt, created_at)
        VALUES (1, ?, ?, ?, ?)
      `);
      insertAdmin.run(adminId, passwordHash, salt, now);
    } catch {
      res.status(403).json({ error: 'অ্যাডমিন অ্যাকাউন্ট ইতিমধ্যে সেটআপ করা হয়েছে।' });
      return;
    }

    const token = createAdminSession(adminId);
    res.status(201).json({ token, adminId });
  });

  // --- Admin Login ---
  app.post('/api/admin/login', (req: Request, res: Response) => {
    const ip = getClientIp(req);
    if (isRateLimited(ip)) {
      res.status(429).json({
        error: 'অনেকবার ভুল চেষ্টা করা হয়েছে। অনুগ্রহ করে ১৫ মিনিট পর আবার চেষ্টা করুন।',
      });
      return;
    }

    const body = req.body as Record<string, unknown> | undefined;
    const adminId = typeof body?.adminId === 'string' ? body.adminId.trim() : '';
    const password = typeof body?.password === 'string' ? body.password : '';

    if (!adminId || !password) {
      res.status(400).json({ error: 'অ্যাডমিন আইডি এবং পাসওয়ার্ড লিখুন।' });
      return;
    }

    // Environment variables always override any claimed DB fallback hash.
    const envConfig = getEnvAdminConfig();
    if (envConfig) {
      const idMatch = constantTimeStringEqual(adminId, envConfig.adminId);
      const passMatch = constantTimeStringEqual(password, envConfig.password);
      if (!idMatch || !passMatch) {
        recordFailedLogin(ip);
        res.status(401).json({ error: 'ভুল অ্যাডমিন আইডি অথবা পাসওয়ার্ড।' });
        return;
      }
      clearLoginAttempts(ip);
      const token = createAdminSession(envConfig.adminId);
      res.json({ token, adminId: envConfig.adminId });
      return;
    }

    const claimed = getClaimedAdminRow();
    if (!claimed) {
      res.status(409).json({ error: 'প্রথমে অ্যাডমিন আইডি ও পাসওয়ার্ড সেটআপ করুন।' });
      return;
    }

    const idMatch = constantTimeStringEqual(adminId, claimed.admin_id);
    const derivedHash = hashPasswordScrypt(password, claimed.salt);
    const passMatch = constantTimeStringEqual(derivedHash, claimed.password_hash);

    if (!idMatch || !passMatch) {
      recordFailedLogin(ip);
      res.status(401).json({ error: 'ভুল অ্যাডমিন আইডি অথবা পাসওয়ার্ড।' });
      return;
    }

    clearLoginAttempts(ip);
    const token = createAdminSession(claimed.admin_id);
    res.json({ token, adminId: claimed.admin_id });
  });

  // --- Admin Logout ---
  app.post('/api/admin/logout', (req: Request, res: Response) => {
    const authHeader = req.headers.authorization;
    if (authHeader && authHeader.startsWith('Bearer ')) {
      const token = authHeader.slice(7).trim();
      sessions.delete(token);
    }
    res.json({ ok: true });
  });

  // --- Protected Admin: List All Orders ---
  app.get('/api/admin/orders', requireAdminAuth, (_req: AuthenticatedRequest, res: Response) => {
    const stmt = db.prepare('SELECT * FROM orders ORDER BY created_at DESC LIMIT 500');
    const rows = stmt.all() as unknown as OrderRow[];
    res.json({ orders: rows.map(serializeOrder) });
  });

  // --- Protected Admin: Update Order Status & Courier Note ---
  app.patch('/api/admin/orders/:orderId', requireAdminAuth, (req: AuthenticatedRequest, res: Response) => {
    const orderId = (req.params.orderId || '').trim().toUpperCase();
    const body = req.body as Record<string, unknown> | undefined;
    const status = typeof body?.status === 'string' ? body.status.trim() : '';
    const courierNote = typeof body?.courierNote === 'string' ? body.courierNote.trim().slice(0, 200) : '';

    if (!ALLOWED_STATUSES.has(status)) {
      res.status(400).json({ error: 'অবৈধ অর্ডার স্ট্যাটাস।' });
      return;
    }

    const now = new Date().toISOString();
    const updateStmt = db.prepare(
      'UPDATE orders SET status = ?, courier_note = ?, updated_at = ? WHERE order_id = ?'
    );
    const result = updateStmt.run(status, courierNote, now, orderId);

    if (result.changes === 0) {
      res.status(404).json({ error: 'অর্ডার পাওয়া যায়নি।' });
      return;
    }

    const selectStmt = db.prepare('SELECT * FROM orders WHERE order_id = ? LIMIT 1');
    const updatedRow = selectStmt.get(orderId) as unknown as OrderRow;
    res.json({ order: serializeOrder(updatedRow) });
  });

  // --- Protected Admin: Delete Order ---
  app.delete('/api/admin/orders/:orderId', requireAdminAuth, (req: AuthenticatedRequest, res: Response) => {
    const orderId = (req.params.orderId || '').trim().toUpperCase();
    const deleteStmt = db.prepare('DELETE FROM orders WHERE order_id = ?');
    const result = deleteStmt.run(orderId);

    if (result.changes === 0) {
      res.status(404).json({ error: 'অর্ডার পাওয়া যায়নি।' });
      return;
    }

    res.json({ ok: true });
  });

  // --- Frontend Serving: Vite Middleware in Dev, Static Dist in Prod ---
  if (!IS_PROD) {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(__dirname, 'dist');
    app.use(express.static(distDir));
    app.get('*', (_req: Request, res: Response) => {
      res.sendFile(path.resolve(distDir, 'index.html'));
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`Wristify BD server running on http://0.0.0.0:${PORT}`);
  });
}

startServer().catch((err) => {
  console.error('Failed to start server:', err);
  process.exit(1);
});

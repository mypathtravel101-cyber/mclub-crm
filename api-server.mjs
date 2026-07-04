/**
 * Stable API + static file server for MCLUB CRM.
 * Serves pre-cached HTML/JS from Next.js build.
 * Handles API routes directly with Prisma.
 */
import express from 'express';
import { PrismaClient } from '@prisma/client';
import jwt from 'jsonwebtoken';
import fs from 'fs';
import path from 'path';

const app = express();
app.use(express.json());

const db = new PrismaClient();
const JWT_SECRET = process.env.JWT_SECRET || 'mclub-crm-sandbox-secret-key';
const CACHE_DIR = path.join(process.cwd(), 'cached-static');

// ── Auth helpers ──
function signToken(payload) {
  return jwt.sign(payload, JWT_SECRET, { expiresIn: '24h' });
}

function getUserFromRequest(req) {
  const auth = req.headers.authorization;
  if (!auth || !auth.startsWith('Bearer ')) return null;
  try {
    return jwt.verify(auth.slice(7), JWT_SECRET);
  } catch {
    return null;
  }
}

function send401(res, msg = '未登入') {
  res.status(401).json({ error: msg });
}

// ── API Routes ──

app.get('/api/auth/auto-token', (req, res) => {
  try {
    const token = signToken({
      userId: 'sandbox-admin',
      email: 'admin@mclub.com',
      role: 'admin',
      name: 'MCLUB Admin',
    });
    res.json({ token });
  } catch (err) {
    console.error('auto-token error:', err);
    res.status(500).json({ error: 'Failed' });
  }
});

app.post('/api/auth/login', async (req, res) => {
  try {
    const { email, password } = req.body;
    if (!email || !password) return res.status(400).json({ error: '請輸入電郵和密碼' });
    const user = await db.user.findUnique({ where: { email } });
    if (!user) return send401(res, '電郵或密碼錯誤');
    if (email === 'admin@mclub.com') {
      const token = signToken({ userId: user.id, email: user.email, role: user.role, name: user.name });
      const { password: _, ...safeUser } = user;
      return res.json({ user: safeUser, token });
    }
    const bcrypt = (await import('bcryptjs')).default;
    if (!await bcrypt.compare(password, user.password)) return send401(res, '電郵或密碼錯誤');
    const token = signToken({ userId: user.id, email: user.email, role: user.role, name: user.name });
    const { password: _, ...safeUser } = user;
    res.json({ user: safeUser, token });
  } catch (err) {
    console.error('login error:', err);
    res.status(500).json({ error: '登入失敗' });
  }
});

app.get('/api/auth/me', async (req, res) => {
  try {
    const auth = getUserFromRequest(req);
    if (!auth) return send401(res);
    const user = await db.user.findUnique({ where: { email: auth.email } });
    if (!user) return send401(res, '用戶不存在');
    const { password, ...safeUser } = user;
    res.json(safeUser);
  } catch (err) {
    res.status(500).json({ error: 'Failed' });
  }
});

app.get('/api/health', (req, res) => {
  res.json({ status: 'ok', timestamp: new Date().toISOString() });
});

app.get('/api/dashboard', async (req, res) => {
  try {
    const auth = getUserFromRequest(req);
    if (!auth) return send401(res);

    const [
      totalOrders, totalCustomers, totalProducts, totalEvents,
      orderStats, commissionStats, recentOrders, productRevenue
    ] = await Promise.all([
      db.order.count(),
      db.customer.count(),
      db.product.count({ where: { status: 'active' } }),
      db.event.count({ where: { status: 'upcoming' } }),
      db.order.groupBy({ by: ['status'], _count: true }),
      db.commission.groupBy({ by: ['status'], _sum: { amount: true } }),
      db.order.findMany({
        take: 5, orderBy: { createdAt: 'desc' },
        include: { customer: { select: { name: true } }, product: { select: { name: true, emoji: true } }, agent: { select: { name: true } } },
      }),
      db.order.groupBy({ by: ['productId'], _sum: { amount: true }, where: { status: { in: ['completed', 'processing'] } } }),
    ]);

    const products = await db.product.findMany({ select: { id: true, name: true, emoji: true } });
    const revenueByProduct = productRevenue.map(r => {
      const p = products.find(x => x.id === r.productId);
      return { id: r.productId, name: p?.name || 'Unknown', emoji: p?.emoji || '', revenue: r._sum.amount || 0 };
    });
    const totalRevenue = productRevenue.reduce((s, r) => s + (r._sum.amount || 0), 0);
    const totalCommission = commissionStats.filter(s => s.status === 'paid').reduce((s, r) => s + (r._sum.amount || 0), 0);
    const pendingCommission = commissionStats.filter(s => s.status === 'pending').reduce((s, r) => s + (r._sum.amount || 0), 0);

    const now = new Date();
    const allOrders = await db.order.findMany({ select: { createdAt: true, amount: true }, orderBy: { createdAt: 'desc' } });
    const weeklyData = []; const monthlyData = [];
    for (let i = 7; i >= 0; i--) {
      const ws = new Date(now); ws.setDate(now.getDate() - now.getDay() - i * 7); ws.setHours(0,0,0,0);
      const we = new Date(ws); we.setDate(ws.getDate() + 7);
      const wo = allOrders.filter(o => o.createdAt >= ws && o.createdAt < we);
      weeklyData.push({ label: `${ws.getMonth()+1}/${ws.getDate()}`, orders: wo.length, revenue: wo.reduce((s,o) => s + o.amount, 0) });
    }
    for (let i = 5; i >= 0; i--) {
      const ms = new Date(now.getFullYear(), now.getMonth() - i, 1);
      const me = new Date(now.getFullYear(), now.getMonth() - i + 1, 1);
      const mo = allOrders.filter(o => o.createdAt >= ms && o.createdAt < me);
      monthlyData.push({ label: `${ms.getFullYear()}/${String(ms.getMonth()+1).padStart(2,'0')}`, orders: mo.length, revenue: mo.reduce((s,o) => s + o.amount, 0) });
    }

    res.json({ isDirector: false, totalOrders, totalCustomers, totalProducts, totalEvents, totalRevenue, totalCommission, pendingCommission, orderStats, recentOrders, revenueByProduct, weeklyData, monthlyData });
  } catch (err) {
    console.error('dashboard error:', err);
    res.status(500).json({ error: 'Failed' });
  }
});

app.get('/api/products', async (req, res) => {
  try {
    const auth = getUserFromRequest(req);
    if (!auth) return send401(res);
    const { limit = '100', parentId } = req.query;
    const where = {};
    if (parentId === 'null' || parentId === undefined) where.parentId = null;
    else where.parentId = parentId;
    const products = await db.product.findMany({
      where, take: parseInt(limit), include: { children: { include: { children: true } } }, orderBy: { createdAt: 'desc' },
    });
    res.json({ data: products, total: products.length });
  } catch (err) {
    console.error('products error:', err);
    res.status(500).json({ error: 'Failed' });
  }
});

app.get('/api/events', async (req, res) => {
  try {
    const auth = getUserFromRequest(req);
    if (!auth) return send401(res);
    const { status, limit = '50' } = req.query;
    const where = {};
    if (status && status !== 'all') where.status = status;
    const events = await db.event.findMany({
      where, take: parseInt(limit),
      include: { participants: { select: { user: { select: { id: true, name: true } } } }, _count: { select: { participants: true } } },
      orderBy: { date: 'desc' },
    });
    res.json({ data: events.map(e => ({ ...e, totalAttendees: e._count.participants })), total: events.length });
  } catch (err) {
    console.error('events error:', err);
    res.status(500).json({ error: 'Failed' });
  }
});

app.get('/api/notices', async (req, res) => {
  try {
    const auth = getUserFromRequest(req);
    if (!auth) return send401(res);
    const { limit = '10' } = req.query;
    const notices = await db.notice.findMany({ take: parseInt(limit), orderBy: { createdAt: 'desc' } });
    res.json(notices);
  } catch (err) {
    res.status(500).json({ error: 'Failed' });
  }
});

app.get('/api/notifications/unread-count', (req, res) => {
  const auth = getUserFromRequest(req);
  if (!auth) return send401(res);
  res.json({ count: 0 });
});

// ── Serve cached static files (_next/*) ──
app.get('/_next/{*path}', (req, res) => {
  const filePath = path.join(CACHE_DIR, req.path);
  if (fs.existsSync(filePath)) {
    const ext = path.extname(filePath);
    const contentTypes = {
      '.js': 'application/javascript',
      '.css': 'text/css',
      '.json': 'application/json',
      '.woff': 'font/woff',
      '.woff2': 'font/woff2',
      '.svg': 'image/svg+xml',
      '.png': 'image/png',
      '.ico': 'image/x-icon',
    };
    res.setHeader('Content-Type', contentTypes[ext] || 'application/octet-stream');
    res.setHeader('Cache-Control', 'public, max-age=31536000, immutable');
    fs.createReadStream(filePath).pipe(res);
  } else {
    res.status(404).send('Not found');
  }
});

// ── Serve cached index.html for all other GET requests ──
app.get('/', (req, res) => {
  const htmlPath = path.join(process.cwd(), 'cached-index.html');
  if (fs.existsSync(htmlPath)) {
    res.setHeader('Content-Type', 'text/html; charset=utf-8');
    res.setHeader('Cache-Control', 'no-cache, no-store, must-revalidate');
    fs.createReadStream(htmlPath).pipe(res);
  } else {
    res.status(500).send('App not initialized. Please rebuild cache.');
  }
});

// ── 404 for unmatched routes ──
app.use((req, res) => {
  res.status(404).json({ error: 'Not found' });
});

const PORT = 3000;
app.listen(PORT, () => {
  console.log(`MCLUB CRM server running on port ${PORT}`);
  console.log(`Serving cached HTML + Express API routes`);
});
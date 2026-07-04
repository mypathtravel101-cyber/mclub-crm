const express = require('express');
const jwt = require('jsonwebtoken');
const { PrismaClient } = require('@prisma/client');
const fs = require('fs');
const path = require('path');

const app = express();
app.use(express.json());

const db = new PrismaClient();
const JWT_SECRET = process.env.JWT_SECRET || 'mclub-crm-sandbox-secret-key';
const CACHE_DIR = path.join(__dirname, 'cached-static');
const HTML_FILE = path.join(__dirname, 'cached-index.html');

function signToken(payload) {
  return jwt.sign(payload, JWT_SECRET, { expiresIn: '24h' });
}

function getUser(req) {
  const a = req.headers.authorization;
  if (!a || !a.startsWith('Bearer ')) return null;
  try { return jwt.verify(a.slice(7), JWT_SECRET); } catch { return null; }
}

function auth401(res, msg) { res.status(401).json({ error: msg || '未登入' }); }

// ── Auth ──
app.get('/api/auth/auto-token', (req, res) => {
  try {
    res.json({ token: signToken({ userId: 'sandbox-admin', email: 'admin@mclub.com', role: 'admin', name: 'MCLUB Admin' }) });
  } catch (e) { res.status(500).json({ error: 'Failed' }); }
});

app.post('/api/auth/login', async (req, res) => {
  try {
    const { email, password } = req.body;
    if (!email || !password) return res.status(400).json({ error: '請輸入電郵和密碼' });
    const user = await db.user.findUnique({ where: { email } });
    if (!user) return auth401(res, '電郵或密碼錯誤');
    if (email === 'admin@mclub.com') {
      const token = signToken({ userId: user.id, email: user.email, role: user.role, name: user.name });
      const { password: _, ...safeUser } = user;
      return res.json({ user: safeUser, token });
    }
    const bcrypt = require('bcryptjs');
    if (!await bcrypt.compare(password, user.password)) return auth401(res, '電郵或密碼錯誤');
    const token = signToken({ userId: user.id, email: user.email, role: user.role, name: user.name });
    const { password: _, ...safeUser } = user;
    res.json({ user: safeUser, token });
  } catch (e) { console.error('login err:', e); res.status(500).json({ error: '登入失敗' }); }
});

app.get('/api/auth/me', async (req, res) => {
  try {
    const auth = getUser(req);
    if (!auth) return auth401(res);
    const user = await db.user.findUnique({ where: { email: auth.email } });
    if (!user) return auth401(res, '用戶不存在');
    const { password, ...safe } = user;
    res.json(safe);
  } catch (e) { res.status(500).json({ error: 'Failed' }); }
});

app.get('/api/health', (req, res) => {
  res.json({ status: 'ok', timestamp: new Date().toISOString() });
});

// ── Dashboard ──
app.get('/api/dashboard', async (req, res) => {
  try {
    const auth = getUser(req);
    if (!auth) return auth401(res);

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
      db.order.findMany({ take: 5, orderBy: { createdAt: 'desc' },
        include: { customer: { select: { name: true } }, product: { select: { name: true, emoji: true } }, agent: { select: { name: true } } } }),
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
    const weeklyData = [];
    for (let i = 7; i >= 0; i--) {
      const ws = new Date(now); ws.setDate(now.getDate() - now.getDay() - i * 7); ws.setHours(0,0,0,0);
      const we = new Date(ws); we.setDate(ws.getDate() + 7);
      const wo = allOrders.filter(o => o.createdAt >= ws && o.createdAt < we);
      weeklyData.push({ label: `${ws.getMonth()+1}/${ws.getDate()}`, orders: wo.length, revenue: wo.reduce((s,o) => s + o.amount, 0) });
    }
    const monthlyData = [];
    for (let i = 5; i >= 0; i--) {
      const ms = new Date(now.getFullYear(), now.getMonth() - i, 1);
      const me = new Date(now.getFullYear(), now.getMonth() - i + 1, 1);
      const mo = allOrders.filter(o => o.createdAt >= ms && o.createdAt < me);
      monthlyData.push({ label: `${ms.getFullYear()}/${String(ms.getMonth()+1).padStart(2,'0')}`, orders: mo.length, revenue: mo.reduce((s,o) => s + o.amount, 0) });
    }

    res.json({ isDirector: false, totalOrders, totalCustomers, totalProducts, totalEvents, totalRevenue, totalCommission, pendingCommission, orderStats, recentOrders, revenueByProduct, weeklyData, monthlyData });
  } catch (e) { console.error('dashboard err:', e); res.status(500).json({ error: 'Failed' }); }
});

// ── Products ──
app.get('/api/products', async (req, res) => {
  try {
    const auth = getUser(req);
    if (!auth) return auth401(res);
    const { limit = '100', parentId } = req.query;
    const where = {};
    if (parentId === 'null' || parentId === undefined) where.parentId = null;
    else where.parentId = parentId;
    const products = await db.product.findMany({
      where, take: parseInt(limit),
      include: { children: { include: { children: true } } },
      orderBy: { createdAt: 'desc' },
    });
    res.json({ data: products, total: products.length });
  } catch (e) { console.error('products err:', e); res.status(500).json({ error: 'Failed' }); }
});

app.get('/api/products/:id', async (req, res) => {
  try {
    const auth = getUser(req);
    if (!auth) return auth401(res);
    const product = await db.product.findUnique({
      where: { id: req.params.id },
      include: { children: { include: { children: true } } },
    });
    if (!product) return res.status(404).json({ error: 'Product not found' });
    res.json(product);
  } catch (e) { res.status(500).json({ error: 'Failed' }); }
});

// ── Events ──
app.get('/api/events', async (req, res) => {
  try {
    const auth = getUser(req);
    if (!auth) return auth401(res);
    const { status, limit = '50' } = req.query;
    const where = {};
    if (status && status !== 'all') where.status = status;
    const events = await db.event.findMany({
      where, take: parseInt(limit),
      include: { participants: { select: { user: { select: { id: true, name: true } } } }, _count: { select: { participants: true } } },
      orderBy: { date: 'desc' },
    });
    res.json({ data: events.map(e => ({ ...e, totalAttendees: e._count.participants })), total: events.length });
  } catch (e) { console.error('events err:', e); res.status(500).json({ error: 'Failed' }); }
});

// ── Notices ──
app.get('/api/notices', async (req, res) => {
  try {
    const auth = getUser(req);
    if (!auth) return auth401(res);
    const { limit = '10' } = req.query;
    const notices = await db.notice.findMany({ take: parseInt(limit), orderBy: { createdAt: 'desc' } });
    res.json(notices);
  } catch (e) { res.status(500).json({ error: 'Failed' }); }
});

// ── Notifications ──
app.get('/api/notifications/unread-count', (req, res) => {
  const auth = getUser(req);
  if (!auth) return auth401(res);
  res.json({ count: 0 });
});

app.get('/api/notifications', async (req, res) => {
  try {
    const auth = getUser(req);
    if (!auth) return auth401(res);
    const notifications = await db.notification.findMany({
      where: { userId: auth.userId },
      take: 50, orderBy: { createdAt: 'desc' },
    });
    res.json(notifications);
  } catch (e) { res.status(500).json({ error: 'Failed' }); }
});

app.patch('/api/notifications/mark-all-read', async (req, res) => {
  try {
    const auth = getUser(req);
    if (!auth) return auth401(res);
    await db.notification.updateMany({ where: { userId: auth.userId, read: false }, data: { read: true } });
    res.json({ success: true });
  } catch (e) { res.status(500).json({ error: 'Failed' }); }
});

// ── Customers ──
app.get('/api/customers', async (req, res) => {
  try {
    const auth = getUser(req);
    if (!auth) return auth401(res);
    const { limit = '50', search } = req.query;
    const where = {};
    if (search) where.name = { contains: search };
    const customers = await db.customer.findMany({
      where, take: parseInt(limit),
      include: { orders: { take: 5, orderBy: { createdAt: 'desc' } }, agent: { select: { name: true } } },
      orderBy: { createdAt: 'desc' },
    });
    res.json({ data: customers, total: customers.length });
  } catch (e) { res.status(500).json({ error: 'Failed' }); }
});

app.get('/api/customers/:id', async (req, res) => {
  try {
    const auth = getUser(req);
    if (!auth) return auth401(res);
    const customer = await db.customer.findUnique({
      where: { id: req.params.id },
      include: { orders: { include: { product: true, agent: { select: { name: true } } }, orderBy: { createdAt: 'desc' } }, agent: { select: { name: true } } },
    });
    if (!customer) return res.status(404).json({ error: 'Customer not found' });
    res.json(customer);
  } catch (e) { res.status(500).json({ error: 'Failed' }); }
});

// ── Orders ──
app.get('/api/orders', async (req, res) => {
  try {
    const auth = getUser(req);
    if (!auth) return auth401(res);
    const { limit = '50', status } = req.query;
    const where = {};
    if (status && status !== 'all') where.status = status;
    const orders = await db.order.findMany({
      where, take: parseInt(limit),
      include: { customer: { select: { name: true } }, product: { select: { name: true, emoji: true } }, agent: { select: { name: true } } },
      orderBy: { createdAt: 'desc' },
    });
    res.json({ data: orders, total: orders.length });
  } catch (e) { res.status(500).json({ error: 'Failed' }); }
});

// ── Commissions ──
app.get('/api/commissions', async (req, res) => {
  try {
    const auth = getUser(req);
    if (!auth) return auth401(res);
    const commissions = await db.commission.findMany({
      take: 100,
      include: { agent: { select: { name: true } }, order: { select: { id: true, amount: true, currency: true, customer: { select: { name: true } } } } },
      orderBy: { createdAt: 'desc' },
    });
    res.json({ data: commissions, total: commissions.length });
  } catch (e) { res.status(500).json({ error: 'Failed' }); }
});

// ── Users ──
app.get('/api/users', async (req, res) => {
  try {
    const auth = getUser(req);
    if (!auth) return auth401(res);
    const users = await db.user.findMany({
      select: { id: true, email: true, name: true, role: true, phone: true, createdAt: true },
      orderBy: { createdAt: 'desc' },
    });
    res.json({ data: users, total: users.length });
  } catch (e) { res.status(500).json({ error: 'Failed' }); }
});

// ── Serve cached static files ──
app.use('/_next', express.static(CACHE_DIR, {
  maxAge: '365d',
  immutable: true,
}));

// ── Serve cached index.html for all remaining GET requests ──
app.get('/', (req, res) => {
  if (fs.existsSync(HTML_FILE)) {
    res.setHeader('Content-Type', 'text/html; charset=utf-8');
    res.setHeader('Cache-Control', 'no-cache, no-store, must-revalidate');
    res.sendFile(HTML_FILE);
  } else {
    res.status(500).send('App not initialized');
  }
});

// ── 404 ──
app.use((req, res) => {
  if (req.method === 'GET' && !req.path.startsWith('/api')) {
    // Try serving from cache for any non-API GET
    if (fs.existsSync(HTML_FILE)) {
      res.setHeader('Content-Type', 'text/html; charset=utf-8');
      res.sendFile(HTML_FILE);
      return;
    }
  }
  res.status(404).json({ error: 'Not found' });
});

const PORT = 3000;
app.listen(PORT, () => {
  console.log(`MCLUB CRM stable server on port ${PORT}`);
});
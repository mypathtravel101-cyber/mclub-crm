const http = require('http');
const { PrismaClient } = require('/home/z/my-project/node_modules/@prisma/client');
const jwt = require('/home/z/my-project/node_modules/jsonwebtoken');
const bcrypt = require('/home/z/my-project/node_modules/bcryptjs');

const prisma = new PrismaClient();
const JWT_SECRET = 'mclub-crm-sandbox-secret-key';

function verifyToken(token) {
  try { return jwt.verify(token, JWT_SECRET); } catch { return null; }
}

function getAuth(req) {
  const auth = req.headers['authorization'];
  if (!auth || !auth.startsWith('Bearer ')) return null;
  return verifyToken(auth.slice(7));
}

const server = http.createServer(async (req, res) => {
  const url = new URL(req.url, 'http://localhost');
  
  // Health check
  if (url.pathname === '/api/health') {
    res.writeHead(200, {'Content-Type': 'application/json'});
    res.end(JSON.stringify({status: 'ok', timestamp: new Date().toISOString()}));
    return;
  }
  
  // Login
  if (req.method === 'POST' && url.pathname === '/api/auth/login') {
    try {
      const body = await getBody(req);
      const {email, password} = JSON.parse(body);
      const user = await prisma.user.findUnique({where: {email}});
      if (!user || !bcrypt.compareSync(password, user.password)) {
        res.writeHead(401, {'Content-Type': 'application/json'});
        res.end(JSON.stringify({error: '電郵或密碼錯誤'}));
        return;
      }
      const token = jwt.sign({userId: user.id, email: user.email, role: user.role, name: user.name}, JWT_SECRET, {expiresIn: '24h'});
      const {password: _, ...safeUser} = user;
      res.writeHead(200, {'Content-Type': 'application/json'});
      res.end(JSON.stringify({user: safeUser, token}));
    } catch(e) {
      res.writeHead(500, {'Content-Type': 'application/json'});
      res.end(JSON.stringify({error: e.message}));
    }
    return;
  }
  
  // Me
  if (url.pathname === '/api/auth/me') {
    const auth = getAuth(req);
    if (!auth) { res.writeHead(401, {'Content-Type': 'application/json'}); res.end(JSON.stringify({error: 'Unauthorized'})); return; }
    const user = await prisma.user.findUnique({where: {id: auth.userId}, select: {id:true,email:true,name:true,role:true,phone:true,avatar:true,createdAt:true,updatedAt:true}});
    res.writeHead(200, {'Content-Type': 'application/json'});
    res.end(JSON.stringify(user));
    return;
  }
  
  // Dashboard
  if (url.pathname === '/api/dashboard') {
    const auth = getAuth(req);
    if (!auth) { res.writeHead(401, {'Content-Type': 'application/json'}); res.end(JSON.stringify({error: 'Unauthorized'})); return; }
    
    try {
      const [totalOrders, totalCustomers, totalProducts, totalEvents, orderStats, commissionStats, recentOrders, productRevenue] = await Promise.all([
        prisma.order.count(),
        prisma.customer.count(),
        prisma.product.count({where: {status: 'active'}}),
        prisma.event.count({where: {status: 'upcoming'}}),
        prisma.order.groupBy({by: ['status'], _count: true}),
        prisma.commission.groupBy({by: ['status'], _sum: {amount: true}}),
        prisma.order.findMany({take: 5, orderBy: {createdAt: 'desc'}, include: {
          customer: {select: {name: true}}, product: {select: {name: true, emoji: true}}, agent: {select: {name: true}}
        }}),
        prisma.order.groupBy({by: ['productId'], _sum: {amount: true}, where: {status: {in: ['completed', 'processing']}}}),
      ]);
      
      const products = await prisma.product.findMany({select: {id: true, name: true, emoji: true}});
      const revenueByProduct = productRevenue.map(r => {
        const p = products.find(p => p.id === r.productId);
        return {id: r.productId, name: p?.name || 'Unknown', emoji: p?.emoji || '', revenue: r._sum.amount || 0};
      });
      
      const totalRevenue = productRevenue.reduce((s, r) => s + (r._sum.amount || 0), 0);
      const totalCommission = commissionStats.filter(s => s.status === 'paid').reduce((s, st) => s + (st._sum.amount || 0), 0);
      const pendingCommission = commissionStats.filter(s => s.status === 'pending').reduce((s, st) => s + (st._sum.amount || 0), 0);
      
      // Weekly data
      const now = new Date();
      const allOrders = await prisma.order.findMany({select: {createdAt: true, amount: true}});
      const weeklyData = [];
      for (let i = 7; i >= 0; i--) {
        const ws = new Date(now); ws.setDate(now.getDate() - now.getDay() - i * 7); ws.setHours(0,0,0,0);
        const we = new Date(ws); we.setDate(ws.getDate() + 7);
        const wo = allOrders.filter(o => new Date(o.createdAt) >= ws && new Date(o.createdAt) < we);
        weeklyData.push({label: `${ws.getMonth()+1}/${ws.getDate()}`, orders: wo.length, revenue: wo.reduce((s,o) => s + o.amount, 0)});
      }
      
      const monthlyData = [];
      for (let i = 5; i >= 0; i--) {
        const ms = new Date(now.getFullYear(), now.getMonth() - i, 1);
        const me = new Date(now.getFullYear(), now.getMonth() - i + 1, 1);
        const mo = allOrders.filter(o => new Date(o.createdAt) >= ms && new Date(o.createdAt) < me);
        monthlyData.push({label: `${ms.getFullYear()}/${String(ms.getMonth()+1).padStart(2,'0')}`, orders: mo.length, revenue: mo.reduce((s,o) => s + o.amount, 0)});
      }
      
      res.writeHead(200, {'Content-Type': 'application/json'});
      res.end(JSON.stringify({isDirector: false, totalOrders, totalCustomers, totalProducts, totalEvents, totalRevenue, totalCommission, pendingCommission, orderStats, recentOrders, revenueByProduct, weeklyData, monthlyData}));
    } catch(e) {
      console.error('Dashboard error:', e);
      res.writeHead(500, {'Content-Type': 'application/json'});
      res.end(JSON.stringify({error: e.message}));
    }
    return;
  }
  
  // Products
  if (url.pathname === '/api/products') {
    const auth = getAuth(req);
    if (!auth) { res.writeHead(401, {'Content-Type': 'application/json'}); res.end(JSON.stringify({error: 'Unauthorized'})); return; }
    
    const products = await prisma.product.findMany({orderBy: {createdAt: 'asc'}, include: {children: true}});
    const total = await prisma.product.count();
    res.writeHead(200, {'Content-Type': 'application/json'});
    res.end(JSON.stringify({data: products, pagination: {page: 1, limit: 50, total, totalPages: 1}}));
    return;
  }
  
  // Events
  if (url.pathname === '/api/events') {
    const auth = getAuth(req);
    if (!auth) { res.writeHead(401, {'Content-Type': 'application/json'}); res.end(JSON.stringify({error: 'Unauthorized'})); return; }
    
    const status = url.searchParams.get('status');
    const where = status ? {status} : {};
    const events = await prisma.event.findMany({
      where, orderBy: status === 'upcoming' ? {date: 'asc'} : {date: 'desc'},
      include: {participants: {include: {user: {select: {id: true, name: true}}}}, _count: {select: {participants: true}}}
    });
    
    const eventIds = events.map(e => e.id);
    const regCounts = eventIds.length > 0 ? await prisma.eventRegistration.groupBy({
      by: ['eventId'], where: {eventId: {in: eventIds}, status: {not: 'cancelled'}}, _sum: {guests: true}, _count: true
    }) : [];
    const regMap = Object.fromEntries(regCounts.map(r => [r.eventId, r._count + (r._sum.guests || 0)]));
    
    const enriched = events.map(e => ({...e, totalAttendees: (e._count?.participants || 0) + (regMap[e.id] || 0)}));
    const total = await prisma.event.count({where});
    
    res.writeHead(200, {'Content-Type': 'application/json'});
    res.end(JSON.stringify({data: enriched, pagination: {page: 1, limit: 50, total, totalPages: 1}}));
    return;
  }
  
  // Customers
  if (url.pathname === '/api/customers') {
    const auth = getAuth(req);
    if (!auth) { res.writeHead(401, {'Content-Type': 'application/json'}); res.end(JSON.stringify({error: 'Unauthorized'})); return; }
    const customers = await prisma.customer.findMany({orderBy: {createdAt: 'desc'}, include: {referrer: {select: {id: true, name: true}}}});
    const total = await prisma.customer.count();
    res.writeHead(200, {'Content-Type': 'application/json'});
    res.end(JSON.stringify({data: customers, pagination: {page: 1, limit: 50, total, totalPages: 1}}));
    return;
  }
  
  // Orders
  if (url.pathname === '/api/orders') {
    const auth = getAuth(req);
    if (!auth) { res.writeHead(401, {'Content-Type': 'application/json'}); res.end(JSON.stringify({error: 'Unauthorized'})); return; }
    const orders = await prisma.order.findMany({orderBy: {createdAt: 'desc'}, include: {
      customer: {select: {name: true}}, product: {select: {name: true, emoji: true}}, agent: {select: {name: true, role: true}}
    }});
    const total = await prisma.order.count();
    res.writeHead(200, {'Content-Type': 'application/json'});
    res.end(JSON.stringify({data: orders, pagination: {page: 1, limit: 50, total, totalPages: 1}}));
    return;
  }
  
  // Commissions
  if (url.pathname === '/api/commissions') {
    const auth = getAuth(req);
    if (!auth) { res.writeHead(401, {'Content-Type': 'application/json'}); res.end(JSON.stringify({error: 'Unauthorized'})); return; }
    const commissions = await prisma.commission.findMany({orderBy: {createdAt: 'desc'}, include: {
      agent: {select: {name: true, email: true}}
    }});
    const total = await prisma.commission.count();
    res.writeHead(200, {'Content-Type': 'application/json'});
    res.end(JSON.stringify({data: commissions, pagination: {page: 1, limit: 50, total, totalPages: 1}}));
    return;
  }
  
  // Users
  if (url.pathname === '/api/users') {
    const auth = getAuth(req);
    if (!auth) { res.writeHead(401, {'Content-Type': 'application/json'}); res.end(JSON.stringify({error: 'Unauthorized'})); return; }
    const users = await prisma.user.findMany({orderBy: {createdAt: 'desc'}, select: {id: true, email: true, name: true, role: true, phone: true, avatar: true, createdAt: true, updatedAt: true}});
    res.writeHead(200, {'Content-Type': 'application/json'});
    res.end(JSON.stringify({data: users, pagination: {page: 1, limit: 50, total: users.length, totalPages: 1}}));
    return;
  }
  
  // Notifications
  if (url.pathname === '/api/notifications') {
    const auth = getAuth(req);
    if (!auth) { res.writeHead(401, {'Content-Type': 'application/json'}); res.end(JSON.stringify({error: 'Unauthorized'})); return; }
    const notifications = await prisma.notification.findMany({where: {userId: auth.userId}, orderBy: {createdAt: 'desc'}});
    res.writeHead(200, {'Content-Type': 'application/json'});
    res.end(JSON.stringify({data: notifications, pagination: {page: 1, limit: 50, total: notifications.length, totalPages: 1}}));
    return;
  }
  
  // Notifications unread count
  if (url.pathname === '/api/notifications/unread-count') {
    const auth = getAuth(req);
    if (!auth) { res.writeHead(401, {'Content-Type': 'application/json'}); res.end(JSON.stringify({error: 'Unauthorized'})); return; }
    const count = await prisma.notification.count({where: {userId: auth.userId, read: false}});
    res.writeHead(200, {'Content-Type': 'application/json'});
    res.end(JSON.stringify({count}));
    return;
  }
  
  // Notices
  if (url.pathname === '/api/notices') {
    const auth = getAuth(req);
    if (!auth) { res.writeHead(401, {'Content-Type': 'application/json'}); res.end(JSON.stringify({error: 'Unauthorized'})); return; }
    const limit = parseInt(url.searchParams.get('limit') || '10');
    const notices = await prisma.notice.findMany({take: limit, orderBy: {createdAt: 'desc'}, include: {author: {select: {name: true}}}});
    res.writeHead(200, {'Content-Type': 'application/json'});
    res.end(JSON.stringify({data: notices}));
    return;
  }
  
  // Seed
  if (url.pathname === '/api/seed' && req.method === 'POST') {
    const auth = getAuth(req);
    if (!auth) { res.writeHead(401, {'Content-Type': 'application/json'}); res.end(JSON.stringify({error: 'Unauthorized'})); return; }
    res.writeHead(200, {'Content-Type': 'application/json'});
    res.end(JSON.stringify({message: 'Seed already done'}));
    return;
  }
  
  // Pass everything else to Next.js (for HTML pages, static assets, etc.)
  // We proxy to the Next.js standalone server
  const proxy = http.request({
    hostname: '127.0.0.1', port: 3001, path: req.url, method: req.method,
    headers: req.headers, timeout: 30000
  }, (proxyRes) => {
    res.writeHead(proxyRes.statusCode, proxyRes.headers);
    proxyRes.pipe(res);
  });
  proxy.on('error', (e) => {
    res.writeHead(502, {'Content-Type': 'text/plain'});
    res.end('Next.js backend not available: ' + e.message);
  });
  req.pipe(proxy);
});

function getBody(req) {
  return new Promise((resolve, reject) => {
    let data = '';
    req.on('data', c => data += c);
    req.on('end', () => resolve(data));
    req.on('error', reject);
  });
}

server.listen(3000, '0.0.0.0', () => {
  console.log('API server on :3000 (proxying non-API to :3001)');
});

// Also start the Next.js standalone server on 3001
const { spawn } = require('child_process');
const nextProc = spawn('node', ['server.js', '-p', '3001', '-H', '0.0.0.0'], {
  cwd: '/home/z/my-project/.next/standalone',
  env: {...process.env, NODE_OPTIONS: '--max-old-space-size=768', PORT: '3001'},
  stdio: ['pipe', 'pipe', 'pipe']
});
nextProc.stdout.on('data', d => console.log('[Next.js]', d.toString().trim()));
nextProc.stderr.on('data', d => console.error('[Next.js:ERR]', d.toString().trim()));
nextProc.on('close', code => {
  console.log('Next.js exited with code', code, 'restarting...');
  // Auto-restart Next.js
  const newProc = spawn('node', ['server.js', '-p', '3001', '-H', '0.0.0.0'], {
    cwd: '/home/z/my-project/.next/standalone',
    env: {...process.env, NODE_OPTIONS: '--max-old-space-size=768', PORT: '3001'},
    stdio: ['pipe', 'pipe', 'pipe']
  });
  newProc.stdout.on('data', d => console.log('[Next.js]', d.toString().trim()));
  newProc.stderr.on('data', d => console.error('[Next.js:ERR]', d.toString().trim()));
});

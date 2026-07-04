const http = require('http');
const fs = require('fs');
const path = require('path');
const Database = require('better-sqlite3');
const jwt = require('/home/z/my-project/node_modules/jsonwebtoken');
const bcrypt = require('/home/z/my-project/node_modules/bcryptjs');

const db = new Database('/home/z/my-project/prisma/dev.db', { readonly: false });
const JWT_SECRET = process.env.JWT_SECRET || 'mclub-crm-sandbox-secret-key';
const STATIC_DIR = '/home/z/my-project/.next/static';
const PRERENDERED_HTML = '/home/z/my-project/.next/server/app/index.html';

// Cache the prerendered HTML
let cachedHTML = null;
try { cachedHTML = fs.readFileSync(PRERENDERED_HTML, 'utf8'); } catch(e) {}

// MIME types
const MIME = {'.js':'application/javascript','.css':'text/css','.woff2':'font/woff2','.woff':'font/woff','.png':'image/png','.jpg':'image/jpeg','.svg':'image/svg+xml','.ico':'image/x-icon','.json':'application/json','.html':'text/html'};

function verifyToken(token) { try { return jwt.verify(token, JWT_SECRET); } catch { return null; } }
function getAuth(req) { const a = req.headers['authorization']; if (!a || !a.startsWith('Bearer ')) return null; return verifyToken(a.slice(7)); }
function json(res, data, status) { res.writeHead(status||200,{'Content-Type':'application/json','Access-Control-Allow-Origin':'*','Access-Control-Allow-Headers':'*'}); res.end(JSON.stringify(data)); }
function getBody(req) { return new Promise(r => { let d=''; req.on('data',c=>d+=c); req.on('end',()=>r(d)); }); }

function serveStatic(res, filePath) {
  const ext = path.extname(filePath);
  const ct = MIME[ext] || 'application/octet-stream';
  try {
    const data = fs.readFileSync(filePath);
    res.writeHead(200, {'Content-Type': ct, 'Cache-Control': 'public, max-age=86400'});
    res.end(data);
  } catch(e) {
    res.writeHead(404); res.end('Not found');
  }
}

const server = http.createServer(async (req, res) => {
  if (req.method === 'OPTIONS') { res.writeHead(204,{'Access-Control-Allow-Origin':'*','Access-Control-Allow-Headers':'*'}); res.end(); return; }
  const url = new URL(req.url, 'http://x');
  const p = url.pathname;

  // Serve static files (_next/static/*)
  if (p.startsWith('/_next/static/')) {
    const filePath = path.join('/home/z/my-project/.next/static', p.substring('/_next/static/'.length));
    return serveStatic(res, filePath);
  }

  // Serve _next/static/media/*
  if (p.startsWith('/_next/static/media/')) {
    const filePath = path.join('/home/z/my-project/.next/static/media', p.substring('/_next/static/media/'.length));
    return serveStatic(res, filePath);
  }

  // Serve favicon
  if (p === '/favicon.ico' || p === '/favicon.svg') {
    return res.writeHead(204).end();
  }

  try {
    // Health
    if (p === '/api/health') return json(res, {status:'ok',timestamp:new Date().toISOString()});

    // Auto-token
    if (p === '/api/auth/auto-token') {
      const user = db.prepare('SELECT * FROM User WHERE email = ?').get('admin@mclub.com');
      if (!user) return json(res, {error:'Admin not found'}, 404);
      const token = jwt.sign({userId:user.id,email:user.email,role:user.role,name:user.name}, JWT_SECRET, {expiresIn:'24h'});
      return json(res, {token});
    }

    // Login
    if (p === '/api/auth/login' && req.method === 'POST') {
      const {email,password} = JSON.parse(await getBody(req));
      const user = db.prepare('SELECT * FROM User WHERE email = ?').get(email);
      if (!user || !bcrypt.compareSync(password, user.password)) return json(res, {error:'電郵或密碼錯誤'}, 401);
      const token = jwt.sign({userId:user.id,email:user.email,role:user.role,name:user.name}, JWT_SECRET, {expiresIn:'24h'});
      const {password:_,...safe} = user;
      return json(res, {user:safe, token});
    }

    // Me
    if (p === '/api/auth/me') {
      const auth = getAuth(req); if (!auth) return json(res, {error:'Unauthorized'}, 401);
      const u = db.prepare('SELECT id,email,name,role,phone,avatar,createdAt,updatedAt FROM User WHERE id=?').get(auth.userId);
      return json(res, u);
    }

    // Unread count
    if (p === '/api/notifications/unread-count') {
      const auth = getAuth(req); if (!auth) return json(res, {error:'Unauthorized'}, 401);
      const {count} = db.prepare('SELECT COUNT(*) as count FROM Notification WHERE userId=? AND read=0').get(auth.userId);
      return json(res, {count});
    }

    // Notifications
    if (p === '/api/notifications') {
      const auth = getAuth(req); if (!auth) return json(res, {error:'Unauthorized'}, 401);
      const rows = db.prepare('SELECT * FROM Notification WHERE userId=? ORDER BY createdAt DESC LIMIT 50').all(auth.userId);
      return json(res, {data:rows, pagination:{page:1,limit:50,total:rows.length,totalPages:1}});
    }

    // Mark all read
    if (p === '/api/notifications/mark-all-read' && req.method === 'POST') {
      const auth = getAuth(req); if (!auth) return json(res, {error:'Unauthorized'}, 401);
      db.prepare('UPDATE Notification SET read=1 WHERE userId=?').run(auth.userId);
      return json(res, {success:true});
    }

    // Read single notification
    if (p.startsWith('/api/notifications/') && req.method === 'PUT') {
      const auth = getAuth(req); if (!auth) return json(res, {error:'Unauthorized'}, 401);
      const id = p.split('/').pop();
      db.prepare('UPDATE Notification SET read=1 WHERE id=? AND userId=?').run(id, auth.userId);
      return json(res, {success:true});
    }

    // Notices
    if (p === '/api/notices') {
      const auth = getAuth(req); if (!auth) return json(res, {error:'Unauthorized'}, 401);
      const limit = parseInt(url.searchParams.get('limit')||'10');
      const rows = db.prepare('SELECT n.*, u.name as authorName FROM Notice n LEFT JOIN User u ON n.authorId=u.id ORDER BY n.createdAt DESC LIMIT ?').all(limit);
      return json(res, {data:rows});
    }

    // Dashboard
    if (p === '/api/dashboard' || p.match(/^\/api\/dashboard\//)) {
      const auth = getAuth(req); if (!auth) return json(res, {error:'Unauthorized'}, 401);
      const totalOrders = db.prepare('SELECT COUNT(*) as c FROM "Order"').get().c;
      const totalCustomers = db.prepare('SELECT COUNT(*) as c FROM Customer').get().c;
      const totalProducts = db.prepare('SELECT COUNT(*) as c FROM Product WHERE status=?').get('active').c;
      const totalEvents = db.prepare('SELECT COUNT(*) as c FROM Event WHERE status=?').get('upcoming').c;
      const orderStats = db.prepare('SELECT status, COUNT(*) as _count FROM "Order" GROUP BY status').all();
      const commissionStats = db.prepare('SELECT status, SUM(amount) as _sum_amount FROM Commission GROUP BY status').all();
      const recentOrders = db.prepare(`SELECT o.id,o.amount,o.currency,o.status,o.createdAt,c.name as customerName,p.name as productName,p.emoji as productEmoji,a.name as agentName FROM "Order" o LEFT JOIN Customer c ON o.customerId=c.id LEFT JOIN Product p ON o.productId=p.id LEFT JOIN User a ON o.agentId=a.id ORDER BY o.createdAt DESC LIMIT 5`).all().map(r=>({id:r.id,amount:r.amount,currency:r.currency,status:r.status,createdAt:r.createdAt,customer:{name:r.customerName},product:{name:r.productName,emoji:r.productEmoji},agent:{name:r.agentName}}));
      const productRevenue = db.prepare(`SELECT o.productId, SUM(o.amount) as revenue FROM "Order" o WHERE o.status IN ('completed','processing') GROUP BY o.productId ORDER BY revenue DESC LIMIT 8`).all();
      const products = db.prepare('SELECT id, name, emoji FROM Product').all();
      const revenueByProduct = productRevenue.map(r=>{const p=products.find(p=>p.id===r.productId);return{id:r.productId,name:p?.name||'Unknown',emoji:p?.emoji||'',revenue:r.revenue};});
      const totalRevenue = productRevenue.reduce((s,r)=>s+r.revenue,0);
      const totalCommission = commissionStats.filter(s=>s.status==='paid').reduce((s,st)=>s+(st._sum_amount||0),0);
      const pendingCommission = commissionStats.filter(s=>s.status==='pending').reduce((s,st)=>s+(st._sum_amount||0),0);
      const now = new Date();
      const allOrders = db.prepare('SELECT createdAt, amount FROM "Order"').all();
      const weeklyData = [];
      for(let i=7;i>=0;i--){const ws=new Date(now);ws.setDate(now.getDate()-now.getDay()-i*7);ws.setHours(0,0,0,0);const we=new Date(ws);we.setDate(ws.getDate()+7);const wo=allOrders.filter(o=>new Date(o.createdAt)>=ws&&new Date(o.createdAt)<we);weeklyData.push({label:`${ws.getMonth()+1}/${ws.getDate()}`,orders:wo.length,revenue:wo.reduce((s,o)=>s+o.amount,0)});}
      const monthlyData = [];
      for(let i=5;i>=0;i--){const ms=new Date(now.getFullYear(),now.getMonth()-i,1);const me=new Date(now.getFullYear(),now.getMonth()-i+1,1);const mo=allOrders.filter(o=>new Date(o.createdAt)>=ms&&new Date(o.createdAt)<me);monthlyData.push({label:`${ms.getFullYear()}/${String(ms.getMonth()+1).padStart(2,'0')}`,orders:mo.length,revenue:mo.reduce((s,o)=>s+o.amount,0)});}
      return json(res, {isDirector:false,totalOrders,totalCustomers,totalProducts,totalEvents,totalRevenue,totalCommission,pendingCommission,orderStats,recentOrders,revenueByProduct,weeklyData,monthlyData});
    }

    // Products
    if (p === '/api/products') {
      const auth = getAuth(req); if (!auth) return json(res, {error:'Unauthorized'}, 401);
      const parentIdParam = url.searchParams.get('parentId');
      let rows;
      if (parentIdParam === 'null') { rows = db.prepare('SELECT * FROM Product WHERE parentId IS NULL ORDER BY createdAt ASC').all(); }
      else if (parentIdParam) { rows = db.prepare('SELECT * FROM Product WHERE parentId = ? ORDER BY createdAt ASC').all(parentIdParam); }
      else { rows = db.prepare('SELECT * FROM Product ORDER BY createdAt ASC').all(); }
      const total = rows.length;
      const children = db.prepare('SELECT * FROM Product WHERE parentId IS NOT NULL').all();
      const data = rows.map(r => { const ch = children.filter(c => c.parentId === r.id); return {...r, children: ch}; });
      return json(res, {data, pagination:{page:1,limit:50,total,totalPages:1}});
    }

    // Single product
    if (p.match(/^\/api\/products\/[^/]+$/)) {
      const auth = getAuth(req); if (!auth) return json(res, {error:'Unauthorized'}, 401);
      const id = p.split('/').pop();
      const row = db.prepare('SELECT * FROM Product WHERE id=?').get(id);
      if (!row) return json(res, {error:'Product not found'}, 404);
      const children = db.prepare('SELECT * FROM Product WHERE parentId=?').all(id);
      return json(res, {...row, children});
    }

    // Events
    if (p === '/api/events') {
      const auth = getAuth(req); if (!auth) return json(res, {error:'Unauthorized'}, 401);
      const status = url.searchParams.get('status');
      let where = '', params = [];
      if (status) { where = 'WHERE e.status=?'; params.push(status); }
      const rows = db.prepare(`SELECT e.* FROM Event e ${where} ORDER BY ${status==='upcoming'?'e.date ASC':'e.date DESC'} LIMIT 50`).all(...params);
      const data = rows.map(e => {
        const parts = db.prepare('SELECT ep.*, u.name as userName FROM EventParticipant ep LEFT JOIN User u ON ep.userId=u.id WHERE ep.eventId=?').all(e.id);
        const regCount = db.prepare('SELECT COUNT(*) as c FROM EventRegistration WHERE eventId=? AND status != ?').get(e.id,'cancelled').c;
        const guestSum = db.prepare('SELECT COALESCE(SUM(guests),0) as s FROM EventRegistration WHERE eventId=? AND status != ?').get(e.id,'cancelled').s;
        return {...e, participants:parts, _count:{participants:parts.length}, totalAttendees:parts.length+regCount+guestSum};
      });
      const total = db.prepare(`SELECT COUNT(*) as c FROM Event e ${where}`).get(...params).c;
      return json(res, {data, pagination:{page:1,limit:50,total,totalPages:1}});
    }

    // Single event
    if (p.match(/^\/api\/events\/[^/]+$/) && !p.includes('/registrations') && !p.includes('/public') && !p.includes('/register')) {
      const auth = getAuth(req); if (!auth) return json(res, {error:'Unauthorized'}, 401);
      const id = p.split('/').pop();
      const row = db.prepare('SELECT * FROM Event WHERE id=?').get(id);
      if (!row) return json(res, {error:'Event not found'}, 404);
      return json(res, row);
    }

    // Event registrations
    if (p.match(/^\/api\/events\/[^/]+\/registrations$/)) {
      const auth = getAuth(req); if (!auth) return json(res, {error:'Unauthorized'}, 401);
      const eventId = p.split('/')[3];
      const regs = db.prepare(`SELECT er.*, c.name as customerName FROM EventRegistration er LEFT JOIN Customer c ON er.customerId=c.id WHERE er.eventId=? ORDER BY er.createdAt DESC`).all(eventId);
      return json(res, {data:regs, pagination:{page:1,limit:50,total:regs.length,totalPages:1}});
    }

    // Customers
    if (p === '/api/customers' || p === '/api/clients') {
      const auth = getAuth(req); if (!auth) return json(res, {error:'Unauthorized'}, 401);
      const rows = db.prepare(`SELECT c.*, u.name as referrerName FROM Customer c LEFT JOIN User u ON c.referrerId=u.id ORDER BY c.createdAt DESC LIMIT 50`).all().map(r=>{
        if(r.referrerId) r.referrer={id:r.referrerId,name:r.referrerName};
        delete r.referrerName; return r;
      });
      return json(res, {data:rows, pagination:{page:1,limit:50,total:rows.length,totalPages:1}});
    }

    // Orders
    if (p === '/api/orders') {
      const auth = getAuth(req); if (!auth) return json(res, {error:'Unauthorized'}, 401);
      const rows = db.prepare(`SELECT o.*, c.name as customerName, p.name as productName, p.emoji as productEmoji, a.name as agentName, a.role as agentRole FROM "Order" o LEFT JOIN Customer c ON o.customerId=c.id LEFT JOIN Product p ON o.productId=p.id LEFT JOIN User a ON o.agentId=a.id ORDER BY o.createdAt DESC LIMIT 50`).all().map(r=>({...r,customer:{name:r.customerName},product:{name:r.productName,emoji:r.productEmoji},agent:{name:r.agentName,role:r.agentRole}}));
      return json(res, {data:rows, pagination:{page:1,limit:50,total:rows.length,totalPages:1}});
    }

    // Commissions
    if (p === '/api/commissions') {
      const auth = getAuth(req); if (!auth) return json(res, {error:'Unauthorized'}, 401);
      const rows = db.prepare(`SELECT c.*, u.name as agentName, u.email as agentEmail FROM Commission c LEFT JOIN User u ON c.agentId=u.id ORDER BY c.createdAt DESC LIMIT 50`).all().map(r=>({...r,agent:{name:r.agentName,email:r.agentEmail}}));
      return json(res, {data:rows, pagination:{page:1,limit:50,total:rows.length,totalPages:1}});
    }

    // Users
    if (p === '/api/users') {
      const auth = getAuth(req); if (!auth) return json(res, {error:'Unauthorized'}, 401);
      const rows = db.prepare('SELECT id,email,name,role,phone,avatar,createdAt,updatedAt FROM User ORDER BY createdAt DESC').all();
      return json(res, {data:rows, pagination:{page:1,limit:50,total:rows.length,totalPages:1}});
    }

    // Seed
    if (p === '/api/seed' && req.method === 'POST') {
      return json(res, {message:'Seed already done'});
    }

    // Serve the prerendered HTML for all other routes (SPA)
    if (cachedHTML) {
      res.writeHead(200, {'Content-Type':'text/html;charset=utf-8','Cache-Control':'no-cache'});
      res.end(cachedHTML);
    } else {
      res.writeHead(500, {'Content-Type':'text/plain'});
      res.end('Prerendered HTML not found');
    }
  } catch(e) {
    console.error('Error:', p, e.message);
    json(res, {error: e.message}, 500);
  }
});

server.listen(3000, '0.0.0.0', () => console.log('MCLUB CRM server on :3000'));

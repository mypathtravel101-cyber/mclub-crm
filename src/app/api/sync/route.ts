import { NextResponse } from 'next/server';
import { requireAuth, requireRole } from '@/lib/auth-helpers';
import { db } from '@/lib/db';
import { Prisma } from '@prisma/client';

const LIVE_URL = process.env.LIVE_URL || 'https://mclubcrm28.space-z.ai';
const ADMIN_EMAIL = process.env.ADMIN_EMAIL || 'admin@mclub.com';
const ADMIN_PASSWORD = process.env.ADMIN_PASSWORD || 'admin123';

function parseDate(d: unknown): Date | null {
  if (!d) return null;
  return new Date(d as string);
}

async function apiFetch(path: string, token: string) {
  const res = await fetch(`${LIVE_URL}${path}`, {
    headers: { Authorization: `Bearer ${token}` },
  });
  if (!res.ok) throw new Error(`API ${path} → ${res.status}`);
  const data = await res.json();
  return Array.isArray(data) ? data : data.data || [];
}

export async function POST(request: Request) {
  try {
    const auth = requireAuth(request);
    if (auth instanceof NextResponse) return auth;
    const roleCheck = requireRole(auth, 'admin');
    if (roleCheck instanceof NextResponse) return roleCheck;

    // 1. Login to live site
    const loginRes = await fetch(`${LIVE_URL}/api/auth/login`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ email: ADMIN_EMAIL, password: ADMIN_PASSWORD }),
    });
    if (!loginRes.ok) {
      return NextResponse.json({ error: '無法登入線上站點' }, { status: 502 });
    }
    const { token } = await loginRes.json();

    // 2. Fetch all live data in parallel
    const [liveUsers, liveCustomers, liveOrders, liveCommissions, liveEvents, liveNotices] =
      await Promise.all([
        apiFetch('/api/users?pageSize=200', token),
        apiFetch('/api/customers?pageSize=200', token),
        apiFetch('/api/orders?pageSize=200', token),
        apiFetch('/api/commissions?pageSize=200', token),
        fetchAllEvents(token),
        apiFetch('/api/notices?limit=200', token),
      ]);

    const stats = { users: { created: 0, updated: 0 }, customers: { created: 0, updated: 0 }, orders: { created: 0, updated: 0 }, commissions: { created: 0, updated: 0 }, events: { created: 0, updated: 0 }, notices: { created: 0, updated: 0 } };

    // 3. Sync Users
    const existingUsers = await db.user.findMany({ select: { id: true, email: true } });
    const userEmailMap = new Map(existingUsers.map(u => [u.email, u.id]));
    const userIdSet = new Set(existingUsers.map(u => u.id));

    for (const u of liveUsers) {
      const exists = userEmailMap.get(u.email) || (userIdSet.has(u.id) ? u.id : null);
      if (exists) {
        await db.user.update({ where: { id: exists }, data: { name: u.name, role: u.role, phone: u.phone || null } });
        stats.users.updated++;
      } else {
        const password = u.role === 'admin' ? ADMIN_PASSWORD : 'changeme123';
        await db.user.create({ data: { id: u.id, email: u.email, name: u.name, password, role: u.role, phone: u.phone || null, createdAt: parseDate(u.createdAt) || new Date() } });
        stats.users.created++;
      }
    }

    // 4. Sync Customers
    const existingCustomers = await db.customer.findMany({ select: { id: true, email: true } });
    const custEmailMap = new Map<string, string>();
    for (const c of existingCustomers) { if (c.email) custEmailMap.set(c.email, c.id); }
    const custIdSet = new Set(existingCustomers.map(c => c.id));

    for (const c of liveCustomers) {
      if (custIdSet.has(c.id)) {
        await db.customer.update({ where: { id: c.id }, data: { name: c.name, email: c.email || null, phone: c.phone || null, company: c.company || null, nationality: c.nationality || null, status: c.status || 'active', notes: c.notes || null, referrerId: c.referrerId || null } });
        stats.customers.updated++;
      } else if (c.email && custEmailMap.has(c.email)) {
        await db.customer.update({ where: { id: custEmailMap.get(c.email)! }, data: { name: c.name, phone: c.phone || null, company: c.company || null, nationality: c.nationality || null, status: c.status || 'active', notes: c.notes || null, referrerId: c.referrerId || null } });
        stats.customers.updated++;
      } else {
        await db.customer.create({ data: { id: c.id, name: c.name, email: c.email || null, phone: c.phone || null, company: c.company || null, nationality: c.nationality || null, status: c.status || 'active', notes: c.notes || null, referrerId: c.referrerId || null, createdAt: parseDate(c.createdAt) || new Date() } });
        stats.customers.created++;
      }
    }

    // 5. Sync Orders
    const existingOrders = await db.order.findMany({ select: { id: true } });
    const orderIdSet = new Set(existingOrders.map(o => o.id));

    for (const o of liveOrders) {
      const data = { customerId: o.customerId, productId: o.productId, agentId: o.agentId, status: o.status || 'pending', amount: o.amount, currency: o.currency || 'HKD', commission: o.commission || 0, notes: o.notes || null };
      if (orderIdSet.has(o.id)) {
        await db.order.update({ where: { id: o.id }, data });
        stats.orders.updated++;
      } else {
        await db.order.create({ data: { id: o.id, ...data, createdAt: parseDate(o.createdAt) || new Date() } });
        stats.orders.created++;
      }
    }

    // 6. Sync Commissions
    const existingCommissions = await db.commission.findMany({ select: { id: true } });
    const commIdSet = new Set(existingCommissions.map(c => c.id));

    for (const c of liveCommissions) {
      const data = { agentId: c.agentId, orderId: c.orderId || null, amount: c.amount, currency: c.currency || 'HKD', status: c.status || 'pending', paidAt: parseDate(c.paidAt) };
      if (commIdSet.has(c.id)) {
        await db.commission.update({ where: { id: c.id }, data });
        stats.commissions.updated++;
      } else {
        await db.commission.create({ data: { id: c.id, ...data, createdAt: parseDate(c.createdAt) || new Date() } });
        stats.commissions.created++;
      }
    }

    // 7. Sync Events
    const existingEvents = await db.event.findMany({ select: { id: true } });
    const eventIdSet = new Set(existingEvents.map(e => e.id));

    for (const e of liveEvents) {
      const data = { title: e.title, description: e.description || null, type: e.type || 'seminar', date: parseDate(e.date) || new Date(), location: e.location || null, maxAttendees: e.maxAttendees || 50, imageUrl: e.imageUrl || null, status: e.status || 'upcoming' };
      if (eventIdSet.has(e.id)) {
        await db.event.update({ where: { id: e.id }, data });
        stats.events.updated++;
      } else {
        await db.event.create({ data: { id: e.id, ...data, createdAt: parseDate(e.createdAt) || new Date() } });
        stats.events.created++;
      }
    }

    // 8. Sync Notices
    const existingNotices = await db.notice.findMany({ select: { id: true } });
    const noticeIdSet = new Set(existingNotices.map(n => n.id));

    for (const n of liveNotices) {
      const data = { title: n.title, content: n.content, category: n.category || 'announcement', targetRoles: n.targetRoles || 'admin,director', authorId: n.authorId, isPinned: n.isPinned || false, isActive: n.isActive !== false };
      if (noticeIdSet.has(n.id)) {
        await db.notice.update({ where: { id: n.id }, data });
        stats.notices.updated++;
      } else {
        await db.notice.create({ data: { id: n.id, ...data, createdAt: parseDate(n.createdAt) || new Date() } });
        stats.notices.created++;
      }
    }

    return NextResponse.json({
      success: true,
      message: '資料同步完成',
      synced: {
        users: liveUsers.length,
        customers: liveCustomers.length,
        orders: liveOrders.length,
        commissions: liveCommissions.length,
        events: liveEvents.length,
        notices: liveNotices.length,
      },
      stats,
    });
  } catch (error) {
    console.error('Sync error:', error);
    return NextResponse.json(
      { error: error instanceof Error ? error.message : '同步失敗' },
      { status: 500 }
    );
  }
}

async function fetchAllEvents(token: string) {
  const all: Record<string, unknown>[] = [];
  for (const status of ['upcoming', 'completed', 'cancelled']) {
    try { all.push(...await apiFetch(`/api/events?pageSize=200&status=${status}`, token)); } catch {}
  }
  try { all.push(...await apiFetch('/api/events?pageSize=200', token)); } catch {}
  const seen = new Set<string>();
  return all.filter(e => { if (seen.has(e.id as string)) return false; seen.add(e.id as string); return true; });
}
#!/usr/bin/env node
/**
 * sync-db-from-live.js
 * Pulls all data from the live MCLUB CRM site via API and syncs to local database.
 * Usage: node scripts/sync-db-from-live.js
 */

const { PrismaClient } = require('@prisma/client');

const LIVE_URL = process.env.LIVE_URL || 'https://mclubcrm28.space-z.ai';
const ADMIN_EMAIL = process.env.ADMIN_EMAIL || 'admin@mclub.com';
const ADMIN_PASSWORD = process.env.ADMIN_PASSWORD || 'admin123';

let token = '';

async function apiFetch(path) {
  const res = await fetch(`${LIVE_URL}${path}`, {
    headers: { Authorization: `Bearer ${token}` },
  });
  if (!res.ok) {
    const text = await res.text();
    throw new Error(`API ${path} returned ${res.status}: ${text.slice(0, 200)}`);
  }
  return res.json();
}

async function login() {
  const res = await fetch(`${LIVE_URL}/api/auth/login`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ email: ADMIN_EMAIL, password: ADMIN_PASSWORD }),
  });
  if (!res.ok) throw new Error(`Login failed: ${res.status}`);
  const data = await res.json();
  token = data.token;
  console.log('✅ Logged in to live site');
}

async function fetchAllUsers() {
  const res = await apiFetch('/api/users?pageSize=100');
  return Array.isArray(res) ? res : res.data || [];
}

async function fetchAllCustomers() {
  const res = await apiFetch('/api/customers?pageSize=100');
  return Array.isArray(res) ? res : res.data || [];
}

async function fetchAllOrders() {
  const res = await apiFetch('/api/orders?pageSize=100');
  return Array.isArray(res) ? res : res.data || [];
}

async function fetchAllCommissions() {
  const res = await apiFetch('/api/commissions?pageSize=100');
  return Array.isArray(res) ? res : res.data || [];
}

async function fetchAllEvents() {
  const all = [];
  // Fetch with different status filters to get all events
  for (const status of ['upcoming', 'completed', 'cancelled']) {
    try {
      const res = await apiFetch(`/api/events?pageSize=100&status=${status}`);
      const list = Array.isArray(res) ? res : res.data || [];
      all.push(...list);
    } catch (e) {
      // Some statuses may not exist
    }
  }
  // Also try without filter
  try {
    const res = await apiFetch('/api/events?pageSize=100');
    const list = Array.isArray(res) ? res : res.data || [];
    all.push(...list);
  } catch (e) {}
  // Deduplicate by id
  const seen = new Set();
  return all.filter(e => {
    if (seen.has(e.id)) return false;
    seen.add(e.id);
    return true;
  });
}

async function fetchAllNotices() {
  const res = await apiFetch('/api/notices?limit=100');
  return Array.isArray(res) ? res : [];
}

async function fetchEventRegistrations(eventId) {
  try {
    const res = await apiFetch(`/api/events/${eventId}/registrations`);
    const data = Array.isArray(res) ? res : res.registrations || res.data || [];
    return Array.isArray(data) ? data : [];
  } catch (e) {
    return [];
  }
}

function parseDate(d) {
  if (!d) return null;
  return new Date(d);
}

async function syncUsers(db, liveUsers) {
  // Get existing users by email
  const existing = await db.user.findMany({ select: { id: true, email: true } });
  const existingByEmail = new Map(existing.map(u => [u.email, u.id]));
  const existingById = new Map(existing.map(u => [u.id, u]));

  let created = 0, updated = 0;

  for (const u of liveUsers) {
    const exists = existingByEmail.get(u.email);
    if (exists) {
      // Update role, name, phone if changed (keep password)
      await db.user.update({
        where: { id: exists },
        data: {
          name: u.name,
          role: u.role,
          phone: u.phone || null,
        },
      });
      updated++;
    } else if (existingById.has(u.id)) {
      // Same ID but different email - update
      await db.user.update({
        where: { id: u.id },
        data: { name: u.name, email: u.email, role: u.role, phone: u.phone || null },
      });
      updated++;
    } else {
      // New user - need a password. Use a default for non-admin users.
      const password = u.role === 'admin' ? ADMIN_PASSWORD : 'changeme123';
      await db.user.create({
        data: {
          id: u.id,
          email: u.email,
          name: u.name,
          password: password, // default password - user should change after first login
          role: u.role,
          phone: u.phone || null,
          createdAt: parseDate(u.createdAt) || new Date(),
        },
      });
      created++;
    }
  }

  console.log(`  Users: ${created} created, ${updated} updated, ${liveUsers.length} total`);
  return liveUsers;
}

async function syncCustomers(db, liveCustomers) {
  const existing = await db.customer.findMany({ select: { id: true, email: true } });
  const existingByEmail = new Map();
  for (const c of existing) {
    if (c.email) existingByEmail.set(c.email, c.id);
  }
  const existingById = new Map(existing.map(c => [c.id, c]));

  let created = 0, updated = 0;

  for (const c of liveCustomers) {
    const existsById = existingById.get(c.id);
    if (existsById) {
      await db.customer.update({
        where: { id: c.id },
        data: {
          name: c.name,
          email: c.email || null,
          phone: c.phone || null,
          company: c.company || null,
          nationality: c.nationality || null,
          status: c.status || 'active',
          notes: c.notes || null,
          referrerId: c.referrerId || null,
        },
      });
      updated++;
    } else if (c.email && existingByEmail.get(c.email)) {
      // Same email different ID - update existing
      await db.customer.update({
        where: { id: existingByEmail.get(c.email) },
        data: {
          name: c.name,
          phone: c.phone || null,
          company: c.company || null,
          nationality: c.nationality || null,
          status: c.status || 'active',
          notes: c.notes || null,
          referrerId: c.referrerId || null,
        },
      });
      updated++;
    } else {
      await db.customer.create({
        data: {
          id: c.id,
          name: c.name,
          email: c.email || null,
          phone: c.phone || null,
          company: c.company || null,
          nationality: c.nationality || null,
          status: c.status || 'active',
          notes: c.notes || null,
          referrerId: c.referrerId || null,
          createdAt: parseDate(c.createdAt) || new Date(),
        },
      });
      created++;
    }
  }

  console.log(`  Customers: ${created} created, ${updated} updated, ${liveCustomers.length} total`);
}

async function syncOrders(db, liveOrders) {
  const existing = await db.order.findMany({ select: { id: true } });
  const existingIds = new Set(existing.map(o => o.id));

  let created = 0, updated = 0;

  for (const o of liveOrders) {
    const data = {
      customerId: o.customerId,
      productId: o.productId,
      agentId: o.agentId,
      status: o.status || 'pending',
      amount: o.amount,
      currency: o.currency || 'HKD',
      commission: o.commission || 0,
      notes: o.notes || null,
    };

    if (existingIds.has(o.id)) {
      await db.order.update({ where: { id: o.id }, data });
      updated++;
    } else {
      await db.order.create({
        data: { id: o.id, ...data, createdAt: parseDate(o.createdAt) || new Date() },
      });
      created++;
    }
  }

  console.log(`  Orders: ${created} created, ${updated} updated, ${liveOrders.length} total`);
}

async function syncCommissions(db, liveCommissions) {
  const existing = await db.commission.findMany({ select: { id: true } });
  const existingIds = new Set(existing.map(c => c.id));

  let created = 0, updated = 0;

  for (const c of liveCommissions) {
    const data = {
      agentId: c.agentId,
      orderId: c.orderId || null,
      amount: c.amount,
      currency: c.currency || 'HKD',
      status: c.status || 'pending',
      paidAt: parseDate(c.paidAt),
    };

    if (existingIds.has(c.id)) {
      await db.commission.update({ where: { id: c.id }, data });
      updated++;
    } else {
      await db.commission.create({
        data: { id: c.id, ...data, createdAt: parseDate(c.createdAt) || new Date() },
      });
      created++;
    }
  }

  console.log(`  Commissions: ${created} created, ${updated} updated, ${liveCommissions.length} total`);
}

async function syncEvents(db, liveEvents) {
  const existing = await db.event.findMany({ select: { id: true } });
  const existingIds = new Set(existing.map(e => e.id));

  let created = 0, updated = 0;

  for (const e of liveEvents) {
    const data = {
      title: e.title,
      description: e.description || null,
      type: e.type || 'seminar',
      date: parseDate(e.date) || new Date(),
      location: e.location || null,
      maxAttendees: e.maxAttendees || 50,
      imageUrl: e.imageUrl || null,
      status: e.status || 'upcoming',
    };

    if (existingIds.has(e.id)) {
      await db.event.update({ where: { id: e.id }, data });
      updated++;
    } else {
      await db.event.create({
        data: { id: e.id, ...data, createdAt: parseDate(e.createdAt) || new Date() },
      });
      created++;
    }
  }

  console.log(`  Events: ${created} created, ${updated} updated, ${liveEvents.length} total`);

  // Sync event registrations
  let regTotal = 0;
  for (const e of liveEvents) {
    const regs = await fetchEventRegistrations(e.id);
    for (const r of regs) {
      regTotal++;
      const existingReg = await db.eventRegistration.findUnique({
        where: { eventId_email: { eventId: e.id, email: r.email } },
      });
      if (!existingReg) {
        await db.eventRegistration.create({
          data: {
            id: r.id,
            eventId: e.id,
            name: r.name,
            email: r.email,
            phone: r.phone || null,
            guests: r.guests || 0,
            notes: r.notes || null,
            status: r.status || 'registered',
            customerId: r.customerId || null,
            createdAt: parseDate(r.createdAt) || new Date(),
          },
        });
      }
    }
  }
  if (regTotal > 0) console.log(`  Event registrations synced: ${regTotal} total`);
}

async function syncNotices(db, liveNotices) {
  const existing = await db.notice.findMany({ select: { id: true } });
  const existingIds = new Set(existing.map(n => n.id));

  let created = 0, updated = 0;

  for (const n of liveNotices) {
    const data = {
      title: n.title,
      content: n.content,
      category: n.category || 'announcement',
      targetRoles: n.targetRoles || 'admin,director',
      authorId: n.authorId,
      isPinned: n.isPinned || false,
      isActive: n.isActive !== false,
    };

    if (existingIds.has(n.id)) {
      await db.notice.update({ where: { id: n.id }, data });
      updated++;
    } else {
      await db.notice.create({
        data: { id: n.id, ...data, createdAt: parseDate(n.createdAt) || new Date() },
      });
      created++;
    }
  }

  console.log(`  Notices: ${created} created, ${updated} updated, ${liveNotices.length} total`);
}

async function main() {
  console.log(`\n🔄 Syncing database from ${LIVE_URL}...\n`);

  const db = new PrismaClient();

  try {
    // 1. Login
    await login();

    // 2. Fetch all live data
    console.log('📥 Fetching live data...');
    const [users, customers, orders, commissions, events, notices] = await Promise.all([
      fetchAllUsers(),
      fetchAllCustomers(),
      fetchAllOrders(),
      fetchAllCommissions(),
      fetchAllEvents(),
      fetchAllNotices(),
    ]);
    console.log(`  Fetched: ${users.length} users, ${customers.length} customers, ${orders.length} orders, ${commissions.length} commissions, ${events.length} events, ${notices.length} notices`);

    // 3. Sync in dependency order
    console.log('\n💾 Writing to local database...');
    await syncUsers(db, users);
    await syncCustomers(db, customers);
    await syncOrders(db, orders);
    await syncCommissions(db, commissions);
    await syncEvents(db, events);
    await syncNotices(db, notices);

    // 4. Verify
    console.log('\n✅ Verification:');
    const finalUsers = await db.user.count();
    const finalCustomers = await db.customer.count();
    const finalOrders = await db.order.count();
    const finalCommissions = await db.commission.count();
    const finalEvents = await db.event.count();
    console.log(`  Users: ${finalUsers}`);
    console.log(`  Customers: ${finalCustomers}`);
    console.log(`  Orders: ${finalOrders}`);
    console.log(`  Commissions: ${finalCommissions}`);
    console.log(`  Events: ${finalEvents}`);
    console.log('\n✅ Sync complete!\n');

  } catch (error) {
    console.error('\n❌ Sync failed:', error.message);
    process.exit(1);
  } finally {
    await db.$disconnect();
  }
}

main();
const express = require('express');
const cors = require('cors');
const bcrypt = require('bcryptjs');
const jwt = require('jsonwebtoken');

const ORDER_STATUSES = ['placed', 'packed', 'out_for_delivery', 'delivered', 'cancelled'];
const FREE_DELIVERY_CENTS = 5000;
const DELIVERY_FEE_CENTS = 499;

// Delivery slots for the next 3 days, 4 windows a day. Returned as ISO date + window label.
function deliverySlots(now = new Date()) {
  const windows = ['09:00-12:00', '12:00-15:00', '15:00-18:00', '18:00-21:00'];
  const out = [];
  for (let d = 0; d < 3; d++) {
    const day = new Date(now.getTime() + d * 86400000).toISOString().slice(0, 10);
    for (const w of windows) out.push(`${day} ${w}`);
  }
  return out;
}

// Luhn check used by the MOCK payment step. No real payment is ever made.
function luhn(num) {
  const d = String(num).replace(/\s/g, '');
  if (!/^\d{13,19}$/.test(d)) return false;
  let sum = 0;
  for (let i = 0; i < d.length; i++) {
    let n = Number(d[d.length - 1 - i]);
    if (i % 2 === 1) { n *= 2; if (n > 9) n -= 9; }
    sum += n;
  }
  return sum % 10 === 0;
}

function createApp(db, secret = process.env.JWT_SECRET || 'dev-secret-change-me') {
  const app = express();
  app.use(cors());
  app.use(express.json());

  const sign = u => jwt.sign({ id: u.id, role: u.role }, secret, { expiresIn: '7d' });
  const publicUser = u => ({ id: u.id, email: u.email, name: u.name, role: u.role });

  function auth(req, res, next) {
    const h = req.headers.authorization || '';
    try {
      req.user = jwt.verify(h.replace(/^Bearer /, ''), secret);
      next();
    } catch { res.status(401).json({ error: 'Login required' }); }
  }
  function admin(req, res, next) {
    if (req.user.role !== 'admin') return res.status(403).json({ error: 'Admins only' });
    next();
  }

  // ---- auth
  app.post('/api/auth/register', (req, res) => {
    const { email, name, password } = req.body || {};
    if (!/^\S+@\S+\.\S+$/.test(email || '')) return res.status(400).json({ error: 'Valid email required' });
    if (!name || !String(name).trim()) return res.status(400).json({ error: 'Name required' });
    if (!password || password.length < 8) return res.status(400).json({ error: 'Password must be at least 8 characters' });
    if (db.prepare('SELECT 1 FROM users WHERE email = ?').get(email.toLowerCase()))
      return res.status(409).json({ error: 'Email already registered' });
    const r = db.prepare('INSERT INTO users (email, name, password_hash) VALUES (?,?,?)')
      .run(email.toLowerCase(), String(name).trim(), bcrypt.hashSync(password, 10));
    const user = db.prepare('SELECT * FROM users WHERE id = ?').get(r.lastInsertRowid);
    res.status(201).json({ token: sign(user), user: publicUser(user) });
  });

  app.post('/api/auth/login', (req, res) => {
    const { email, password } = req.body || {};
    const user = db.prepare('SELECT * FROM users WHERE email = ?').get(String(email || '').toLowerCase());
    if (!user || !bcrypt.compareSync(String(password || ''), user.password_hash))
      return res.status(401).json({ error: 'Wrong email or password' });
    res.json({ token: sign(user), user: publicUser(user) });
  });

  app.get('/api/auth/me', auth, (req, res) => {
    const user = db.prepare('SELECT * FROM users WHERE id = ?').get(req.user.id);
    if (!user) return res.status(401).json({ error: 'Login required' });
    res.json(publicUser(user));
  });

  // ---- products
  app.get('/api/products', (req, res) => {
    const { search = '', category = '' } = req.query;
    const { sort = '', min = '', max = '', deals = '', inStock = '' } = req.query;
    const order = { price_asc: 'p.price_cents ASC', price_desc: 'p.price_cents DESC', rating: 'rating DESC', newest: 'p.id DESC' }[sort] || 'p.id ASC';
    const rows = db.prepare(
      `SELECT p.*, ROUND(AVG(r.rating), 1) AS rating, COUNT(r.id) AS review_count
       FROM products p LEFT JOIN reviews r ON r.product_id = p.id
       WHERE (p.name LIKE ? OR p.description LIKE ? OR p.brand LIKE ?) AND (? = '' OR p.category = ?)
         AND (? = '' OR p.price_cents >= ?) AND (? = '' OR p.price_cents <= ?)
         AND (? = '' OR p.old_price_cents IS NOT NULL) AND (? = '' OR p.stock > 0)
       GROUP BY p.id ORDER BY ${order}`
    ).all(`%${search}%`, `%${search}%`, `%${search}%`, category, category,
      min, Math.round(Number(min) * 100) || 0, max, Math.round(Number(max) * 100) || 0, deals, inStock);
    res.json(rows);
  });
  app.get('/api/suggest', (req, res) => {
    const q = String(req.query.q || '').trim();
    if (q.length < 2) return res.json([]);
    res.json(db.prepare('SELECT id, name, category FROM products WHERE name LIKE ? ORDER BY name LIMIT 6').all(`%${q}%`));
  });
  app.get('/api/products/:id', (req, res) => {
    const p = db.prepare(`SELECT p.*, ROUND(AVG(r.rating), 1) AS rating, COUNT(r.id) AS review_count
      FROM products p LEFT JOIN reviews r ON r.product_id = p.id WHERE p.id = ? GROUP BY p.id`).get(req.params.id);
    if (!p) return res.status(404).json({ error: 'Not found' });
    const related = db.prepare('SELECT * FROM products WHERE category = ? AND id != ? ORDER BY id LIMIT 4').all(p.category, p.id);
    res.json({ ...p, related });
  });
  app.get('/api/categories', (req, res) => {
    res.json(db.prepare('SELECT category AS name, COUNT(*) AS count FROM products GROUP BY category ORDER BY category').all());
  });

  // ---- reviews
  app.get('/api/products/:id/reviews', (req, res) => {
    res.json(db.prepare('SELECT r.id, r.rating, r.comment, r.created_at, u.name FROM reviews r JOIN users u ON u.id = r.user_id WHERE r.product_id = ? ORDER BY r.id DESC').all(req.params.id));
  });
  app.post('/api/products/:id/reviews', auth, (req, res) => {
    const rating = Number((req.body || {}).rating);
    if (!Number.isInteger(rating) || rating < 1 || rating > 5) return res.status(400).json({ error: 'Rating must be 1 to 5' });
    if (!db.prepare('SELECT 1 FROM products WHERE id = ?').get(req.params.id)) return res.status(404).json({ error: 'Not found' });
    const bought = db.prepare(`SELECT 1 FROM order_items i JOIN orders o ON o.id = i.order_id WHERE o.user_id = ? AND i.product_id = ? AND o.status != 'cancelled'`).get(req.user.id, req.params.id);
    if (!bought) return res.status(403).json({ error: 'Only customers who bought this product can review it' });
    const comment = String((req.body || {}).comment || '').trim().slice(0, 1000);
    db.prepare('INSERT INTO reviews (product_id, user_id, rating, comment) VALUES (?,?,?,?) ON CONFLICT(product_id, user_id) DO UPDATE SET rating = excluded.rating, comment = excluded.comment').run(req.params.id, req.user.id, rating, comment);
    res.status(201).json({ ok: true });
  });

  // ---- wishlist
  app.get('/api/wishlist', auth, (req, res) => {
    res.json(db.prepare('SELECT p.* FROM wishlist w JOIN products p ON p.id = w.product_id WHERE w.user_id = ? ORDER BY p.id').all(req.user.id));
  });
  app.put('/api/wishlist/:productId', auth, (req, res) => {
    if (!db.prepare('SELECT 1 FROM products WHERE id = ?').get(req.params.productId)) return res.status(404).json({ error: 'Not found' });
    db.prepare('INSERT OR IGNORE INTO wishlist (user_id, product_id) VALUES (?,?)').run(req.user.id, req.params.productId);
    res.status(204).end();
  });
  app.delete('/api/wishlist/:productId', auth, (req, res) => {
    db.prepare('DELETE FROM wishlist WHERE user_id = ? AND product_id = ?').run(req.user.id, req.params.productId);
    res.status(204).end();
  });

  // ---- address book
  function readAddress(b) {
    const label = String(b.label || '').trim(), line = String(b.line || '').trim(), city = String(b.city || '').trim();
    if (!label || line.length < 5 || !city) return { error: 'Label, street address and city are required' };
    return { value: [label.slice(0, 30), line.slice(0, 200), city.slice(0, 60), String(b.phone || '').trim().slice(0, 30)] };
  }
  app.get('/api/addresses', auth, (req, res) => res.json(db.prepare('SELECT * FROM addresses WHERE user_id = ? ORDER BY id').all(req.user.id)));
  app.post('/api/addresses', auth, (req, res) => {
    const { value, error } = readAddress(req.body || {});
    if (error) return res.status(400).json({ error });
    const r = db.prepare('INSERT INTO addresses (user_id, label, line, city, phone) VALUES (?,?,?,?,?)').run(req.user.id, ...value);
    res.status(201).json(db.prepare('SELECT * FROM addresses WHERE id = ?').get(r.lastInsertRowid));
  });
  app.delete('/api/addresses/:id', auth, (req, res) => {
    const r = db.prepare('DELETE FROM addresses WHERE id = ? AND user_id = ?').run(req.params.id, req.user.id);
    r.changes ? res.status(204).end() : res.status(404).json({ error: 'Not found' });
  });

  // ---- promo codes and delivery slots
  function priceWith(subtotal, code) {
    let discount = 0;
    if (code) {
      const promo = db.prepare('SELECT * FROM promo_codes WHERE code = ? AND active = 1').get(String(code).toUpperCase());
      if (!promo) return { error: 'Promo code not valid' };
      if (subtotal < promo.min_cents) return { error: `Promo code needs a subtotal of at least $${(promo.min_cents / 100).toFixed(2)}` };
      discount = Math.round((subtotal * promo.percent) / 100);
    }
    const delivery = subtotal - discount >= FREE_DELIVERY_CENTS ? 0 : DELIVERY_FEE_CENTS;
    return { discount, delivery, total: subtotal - discount + delivery };
  }
  app.post('/api/promos/validate', (req, res) => {
    const subtotal = Number((req.body || {}).subtotal);
    if (!Number.isFinite(subtotal) || subtotal < 0) return res.status(400).json({ error: 'Invalid subtotal' });
    const r = priceWith(subtotal, (req.body || {}).code);
    r.error ? res.status(400).json({ error: r.error }) : res.json(r);
  });
  app.get('/api/slots', (req, res) => res.json(deliverySlots()));

  function readProduct(body) {
    const name = String(body.name || '').trim();
    const price = Math.round(Number(body.price) * 100);
    const stock = Number(body.stock);
    if (!name) return { error: 'Name required' };
    if (!Number.isFinite(price) || price <= 0) return { error: 'Price must be positive' };
    if (!Number.isInteger(stock) || stock < 0) return { error: 'Stock must be a whole number >= 0' };
    if (!String(body.category || '').trim()) return { error: 'Category required' };
    return { value: [name, String(body.description || ''), String(body.category).trim(), price, stock, String(body.emoji || '📦')] };
  }
  app.post('/api/products', auth, admin, (req, res) => {
    const { value, error } = readProduct(req.body || {});
    if (error) return res.status(400).json({ error });
    const r = db.prepare('INSERT INTO products (name, description, category, price_cents, stock, emoji) VALUES (?,?,?,?,?,?)').run(...value);
    res.status(201).json(db.prepare('SELECT * FROM products WHERE id = ?').get(r.lastInsertRowid));
  });
  app.put('/api/products/:id', auth, admin, (req, res) => {
    const { value, error } = readProduct(req.body || {});
    if (error) return res.status(400).json({ error });
    const r = db.prepare('UPDATE products SET name=?, description=?, category=?, price_cents=?, stock=?, emoji=? WHERE id=?').run(...value, req.params.id);
    if (!r.changes) return res.status(404).json({ error: 'Not found' });
    res.json(db.prepare('SELECT * FROM products WHERE id = ?').get(req.params.id));
  });
  app.delete('/api/products/:id', auth, admin, (req, res) => {
    try {
      const r = db.prepare('DELETE FROM products WHERE id = ?').run(req.params.id);
      r.changes ? res.status(204).end() : res.status(404).json({ error: 'Not found' });
    } catch { res.status(409).json({ error: 'Product is part of existing orders; set stock to 0 instead' }); }
  });

  // ---- orders (checkout with MOCK payment)
  app.post('/api/orders', auth, (req, res) => {
    const { items, card, promoCode, addressId, slot } = req.body || {};
    if (!Array.isArray(items) || items.length === 0) return res.status(400).json({ error: 'Cart is empty' });
    let addressText = String((req.body || {}).address || '').trim();
    if (addressId) {
      const ad = db.prepare('SELECT * FROM addresses WHERE id = ? AND user_id = ?').get(addressId, req.user.id);
      if (!ad) return res.status(400).json({ error: 'Address not found' });
      addressText = `${ad.label}: ${ad.line}, ${ad.city}${ad.phone ? ' (' + ad.phone + ')' : ''}`;
    }
    if (addressText.length < 5) return res.status(400).json({ error: 'Shipping address required' });
    if (!deliverySlots().includes(slot)) return res.status(400).json({ error: 'Choose a delivery slot' });
    if (!card || !luhn(card.number)) return res.status(402).json({ error: 'Card number is invalid (mock payment)' });

    db.exec('BEGIN');
    try {
      let subtotal = 0;
      const lines = [];
      for (const it of items) {
        const qty = Number(it.quantity);
        const p = db.prepare('SELECT * FROM products WHERE id = ?').get(it.productId);
        if (!p || !Number.isInteger(qty) || qty < 1) throw Object.assign(new Error('Invalid item'), { status: 400 });
        if (p.stock < qty) throw Object.assign(new Error(`Not enough stock for ${p.name}`), { status: 409 });
        subtotal += p.price_cents * qty; // price always comes from the DB, never the client
        lines.push({ p, qty });
      }
      const price = priceWith(subtotal, promoCode);
      if (price.error) throw Object.assign(new Error(price.error), { status: 400 });
      const o = db.prepare('INSERT INTO orders (user_id, subtotal_cents, discount_cents, delivery_cents, total_cents, promo_code, slot, address) VALUES (?,?,?,?,?,?,?,?)')
        .run(req.user.id, subtotal, price.discount, price.delivery, price.total, promoCode ? String(promoCode).toUpperCase() : null, slot, addressText);
      db.prepare('INSERT INTO order_events (order_id, status) VALUES (?, ?)').run(o.lastInsertRowid, 'placed');
      for (const { p, qty } of lines) {
        db.prepare('INSERT INTO order_items (order_id, product_id, name, price_cents, quantity) VALUES (?,?,?,?,?)').run(o.lastInsertRowid, p.id, p.name, p.price_cents, qty);
        db.prepare('UPDATE products SET stock = stock - ? WHERE id = ?').run(qty, p.id);
      }
      db.exec('COMMIT');
      res.status(201).json({ id: Number(o.lastInsertRowid), subtotal_cents: subtotal, discount_cents: price.discount, delivery_cents: price.delivery, total_cents: price.total, status: 'placed' });
    } catch (e) {
      db.exec('ROLLBACK');
      res.status(e.status || 500).json({ error: e.message });
    }
  });

  const withItems = o => ({
    ...o,
    items: db.prepare('SELECT product_id, name, price_cents, quantity FROM order_items WHERE order_id = ?').all(o.id),
    events: db.prepare('SELECT status, created_at FROM order_events WHERE order_id = ? ORDER BY id').all(o.id),
  });
  app.get('/api/orders', auth, (req, res) => {
    res.json(db.prepare('SELECT * FROM orders WHERE user_id = ? ORDER BY id DESC').all(req.user.id).map(withItems));
  });
  // Tracking: the client polls this to show live status steps.
  app.get('/api/orders/:id', auth, (req, res) => {
    const o = db.prepare('SELECT * FROM orders WHERE id = ? AND user_id = ?').get(req.params.id, req.user.id);
    o ? res.json(withItems(o)) : res.status(404).json({ error: 'Not found' });
  });
  app.post('/api/orders/:id/cancel', auth, (req, res) => {
    const o = db.prepare('SELECT * FROM orders WHERE id = ? AND user_id = ?').get(req.params.id, req.user.id);
    if (!o) return res.status(404).json({ error: 'Not found' });
    if (o.status !== 'placed') return res.status(409).json({ error: 'Only orders that are not yet packed can be cancelled' });
    db.exec('BEGIN');
    db.prepare("UPDATE orders SET status = 'cancelled' WHERE id = ?").run(o.id);
    db.prepare('INSERT INTO order_events (order_id, status) VALUES (?, ?)').run(o.id, 'cancelled');
    for (const it of db.prepare('SELECT product_id, quantity FROM order_items WHERE order_id = ?').all(o.id))
      db.prepare('UPDATE products SET stock = stock + ? WHERE id = ?').run(it.quantity, it.product_id);
    db.exec('COMMIT');
    res.json({ ok: true });
  });
  app.get('/api/admin/orders', auth, admin, (req, res) => {
    res.json(db.prepare('SELECT o.*, u.email FROM orders o JOIN users u ON u.id = o.user_id ORDER BY o.id DESC').all().map(withItems));
  });
  app.patch('/api/admin/orders/:id', auth, admin, (req, res) => {
    if (!ORDER_STATUSES.includes(req.body && req.body.status)) return res.status(400).json({ error: 'Invalid status' });
    const r = db.prepare('UPDATE orders SET status = ? WHERE id = ?').run(req.body.status, req.params.id);
    if (!r.changes) return res.status(404).json({ error: 'Not found' });
    db.prepare('INSERT INTO order_events (order_id, status) VALUES (?, ?)').run(req.params.id, req.body.status);
    res.json({ ok: true });
  });
  app.get('/api/admin/stats', auth, admin, (req, res) => {
    const live = "status != 'cancelled'";
    res.json({
      revenue_cents: db.prepare(`SELECT COALESCE(SUM(total_cents),0) v FROM orders WHERE ${live}`).get().v,
      orders: db.prepare('SELECT COUNT(*) v FROM orders').get().v,
      customers: db.prepare("SELECT COUNT(*) v FROM users WHERE role = 'customer'").get().v,
      by_status: db.prepare('SELECT status, COUNT(*) count FROM orders GROUP BY status').all(),
      top_products: db.prepare(`SELECT i.name, SUM(i.quantity) sold FROM order_items i JOIN orders o ON o.id = i.order_id WHERE o.${live} GROUP BY i.product_id ORDER BY sold DESC LIMIT 5`).all(),
      low_stock: db.prepare('SELECT id, name, stock FROM products WHERE stock <= 5 ORDER BY stock').all(),
    });
  });

  return app;
}

module.exports = { createApp, luhn, deliverySlots };

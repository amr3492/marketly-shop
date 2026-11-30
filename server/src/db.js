// Uses Node's built-in SQLite (node >= 22), no native compile needed.
const { DatabaseSync } = require('node:sqlite');
const bcrypt = require('bcryptjs');

function openDb(file = process.env.DB_FILE || 'shop.db') {
  const db = new DatabaseSync(file);
  db.exec(`
    PRAGMA foreign_keys = ON;
    CREATE TABLE IF NOT EXISTS users (
      id INTEGER PRIMARY KEY, email TEXT UNIQUE NOT NULL, name TEXT NOT NULL,
      password_hash TEXT NOT NULL, role TEXT NOT NULL DEFAULT 'customer');
    CREATE TABLE IF NOT EXISTS products (
      id INTEGER PRIMARY KEY, name TEXT NOT NULL, description TEXT NOT NULL DEFAULT '',
      category TEXT NOT NULL, price_cents INTEGER NOT NULL CHECK (price_cents > 0),
      stock INTEGER NOT NULL DEFAULT 0 CHECK (stock >= 0), emoji TEXT NOT NULL DEFAULT '📦',
      brand TEXT NOT NULL DEFAULT '', old_price_cents INTEGER, created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP);
    CREATE TABLE IF NOT EXISTS orders (
      id INTEGER PRIMARY KEY, user_id INTEGER NOT NULL REFERENCES users(id),
      subtotal_cents INTEGER NOT NULL DEFAULT 0, discount_cents INTEGER NOT NULL DEFAULT 0, delivery_cents INTEGER NOT NULL DEFAULT 0,
      total_cents INTEGER NOT NULL, status TEXT NOT NULL DEFAULT 'placed', promo_code TEXT, slot TEXT,
      address TEXT NOT NULL, created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP);
    CREATE TABLE IF NOT EXISTS order_events (
      id INTEGER PRIMARY KEY, order_id INTEGER NOT NULL REFERENCES orders(id), status TEXT NOT NULL, created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP);
    CREATE TABLE IF NOT EXISTS reviews (
      id INTEGER PRIMARY KEY, product_id INTEGER NOT NULL REFERENCES products(id), user_id INTEGER NOT NULL REFERENCES users(id),
      rating INTEGER NOT NULL CHECK (rating BETWEEN 1 AND 5), comment TEXT NOT NULL DEFAULT '', created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
      UNIQUE (product_id, user_id));
    CREATE TABLE IF NOT EXISTS wishlist (
      user_id INTEGER NOT NULL REFERENCES users(id), product_id INTEGER NOT NULL REFERENCES products(id), PRIMARY KEY (user_id, product_id));
    CREATE TABLE IF NOT EXISTS addresses (
      id INTEGER PRIMARY KEY, user_id INTEGER NOT NULL REFERENCES users(id), label TEXT NOT NULL, line TEXT NOT NULL, city TEXT NOT NULL, phone TEXT NOT NULL DEFAULT '');
    CREATE TABLE IF NOT EXISTS promo_codes (
      code TEXT PRIMARY KEY, percent INTEGER NOT NULL CHECK (percent BETWEEN 1 AND 90), min_cents INTEGER NOT NULL DEFAULT 0, active INTEGER NOT NULL DEFAULT 1);
    CREATE TABLE IF NOT EXISTS order_items (
      id INTEGER PRIMARY KEY, order_id INTEGER NOT NULL REFERENCES orders(id),
      product_id INTEGER NOT NULL REFERENCES products(id), name TEXT NOT NULL,
      price_cents INTEGER NOT NULL, quantity INTEGER NOT NULL);
  `);
  return db;
}

function seed(db) {
  if (db.prepare('SELECT COUNT(*) c FROM users').get().c === 0) {
    db.prepare('INSERT INTO users (email, name, password_hash, role) VALUES (?,?,?,?)')
      .run('admin@shop.test', 'Admin', bcrypt.hashSync('admin123', 10), 'admin');
  }
  if (db.prepare('SELECT COUNT(*) c FROM promo_codes').get().c === 0) {
    const ip = db.prepare('INSERT INTO promo_codes (code, percent, min_cents) VALUES (?,?,?)');
    ip.run('WELCOME10', 10, 0); ip.run('SAVE20', 20, 10000);
  }
  if (db.prepare('SELECT COUNT(*) c FROM products').get().c === 0) {
    const ins = db.prepare('INSERT INTO products (name, description, category, price_cents, stock, emoji, brand, old_price_cents) VALUES (?,?,?,?,?,?,?,?)');
    [
      ['Mechanical Keyboard', 'Tactile switches, compact 75% layout.', 'Electronics', 7900, 25, '⌨️', 'Keyra', 9900],
      ['Wireless Mouse', 'Ergonomic, 2.4GHz, 12 month battery.', 'Electronics', 2499, 40, '🖱️', 'Keyra', null],
      ['USB-C Hub', '7-in-1 hub with HDMI and card reader.', 'Electronics', 3499, 18, '🔌', 'Portly', 4499],
      ['Wireless Earbuds', 'Noise reduction, 24h with case.', 'Electronics', 5999, 30, '🎧', 'Portly', null],
      ['Notebook (A5)', 'Dotted pages, 120gsm paper.', 'Stationery', 899, 100, '📓', 'Inkwell', null],
      ['Gel Pen Set', 'Pack of 10 colours.', 'Stationery', 599, 80, '🖊️', 'Inkwell', 799],
      ['Desk Lamp', 'LED, adjustable brightness.', 'Home', 2999, 12, '💡', 'Lumo', null],
      ['Coffee Mug', 'Ceramic, 350ml.', 'Home', 1099, 60, '☕', 'Lumo', null],
      ['Ground Coffee 500g', 'Medium roast, freshly packed.', 'Grocery', 1299, 50, '🫘', 'Fresh Corner', null],
      ['Olive Oil 1L', 'Cold pressed extra virgin.', 'Grocery', 1599, 35, '🫒', 'Fresh Corner', 1999],
      ['Backpack', '20L, water resistant, laptop sleeve.', 'Bags', 4999, 15, '🎒', 'Trekka', 6499],
      ['Water Bottle', 'Insulated steel, 750ml.', 'Bags', 1899, 45, '🧴', 'Trekka', null],
    ].forEach(p => ins.run(...p));
  }
}

module.exports = { openDb, seed };

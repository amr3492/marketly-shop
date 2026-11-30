const test = require('node:test');
const assert = require('node:assert');
const { openDb, seed } = require('./db');
const { createApp, luhn, deliverySlots } = require('./app');

const db = openDb(':memory:');
seed(db);
const server = createApp(db, 'test-secret').listen(0);
const base = `http://localhost:${server.address().port}/api`;
const call = (path, { method = 'GET', body, token } = {}) =>
  fetch(base + path, { method, headers: { 'Content-Type': 'application/json', ...(token && { Authorization: `Bearer ${token}` }) }, body: body && JSON.stringify(body) })
    .then(async r => ({ status: r.status, data: r.status === 204 ? null : await r.json() }));

test.after(() => server.close());

test('luhn', () => {
  assert.ok(luhn('4242 4242 4242 4242'));
  assert.ok(!luhn('4242 4242 4242 4241'));
});

test('register, login and validation', async () => {
  assert.strictEqual((await call('/auth/register', { method: 'POST', body: { email: 'bad', name: 'x', password: '12345678' } })).status, 400);
  assert.strictEqual((await call('/auth/register', { method: 'POST', body: { email: 'a@b.co', name: 'Ann', password: 'short' } })).status, 400);
  const ok = await call('/auth/register', { method: 'POST', body: { email: 'a@b.co', name: 'Ann', password: 'password1' } });
  assert.strictEqual(ok.status, 201);
  assert.strictEqual((await call('/auth/register', { method: 'POST', body: { email: 'a@b.co', name: 'Ann', password: 'password1' } })).status, 409);
  assert.strictEqual((await call('/auth/login', { method: 'POST', body: { email: 'a@b.co', password: 'nope' } })).status, 401);
  assert.strictEqual((await call('/auth/me', { token: ok.data.token })).data.email, 'a@b.co');
});

test('products search and admin-only writes', async () => {
  const found = await call('/products?search=mouse');
  assert.strictEqual(found.data.length, 1);
  const cust = (await call('/auth/login', { method: 'POST', body: { email: 'a@b.co', password: 'password1' } })).data.token;
  const p = { name: 'X', price: 5, stock: 1, category: 'Home' };
  assert.strictEqual((await call('/products', { method: 'POST', body: p })).status, 401);
  assert.strictEqual((await call('/products', { method: 'POST', body: p, token: cust })).status, 403);
  const adminToken = (await call('/auth/login', { method: 'POST', body: { email: 'admin@shop.test', password: 'admin123' } })).data.token;
  assert.strictEqual((await call('/products', { method: 'POST', body: p, token: adminToken })).status, 201);
  assert.strictEqual((await call('/products', { method: 'POST', body: { ...p, price: -1 }, token: adminToken })).status, 400);
});

const slot = deliverySlots()[0];

test('checkout: server prices, delivery fee, promo, slot, stock, mock card, tracking', async () => {
  const token = (await call('/auth/login', { method: 'POST', body: { email: 'a@b.co', password: 'password1' } })).data.token;
  const items = [{ productId: 2, quantity: 2, price_cents: 1 }]; // client price ignored, mouse is $24.99
  const card = { number: '4242424242424242' };
  const base = { items, address: '1 Main St', slot, card };
  assert.strictEqual((await call('/orders', { method: 'POST', token, body: { ...base, card: { number: '1234' } } })).status, 402);
  assert.strictEqual((await call('/orders', { method: 'POST', token, body: { ...base, slot: 'nope' } })).status, 400);
  assert.strictEqual((await call('/orders', { method: 'POST', token, body: { ...base, items: [{ productId: 2, quantity: 9999 }] } })).status, 409);
  assert.strictEqual((await call('/orders', { method: 'POST', token, body: { ...base, promoCode: 'SAVE20' } })).status, 400); // needs $100
  const o = await call('/orders', { method: 'POST', token, body: { ...base, promoCode: 'welcome10' } });
  assert.strictEqual(o.status, 201);
  assert.strictEqual(o.data.subtotal_cents, 4998);
  assert.strictEqual(o.data.discount_cents, 500); // 10% rounded
  assert.strictEqual(o.data.delivery_cents, 499); // 4498 < 5000
  assert.strictEqual(o.data.total_cents, 4998 - 500 + 499);
  assert.strictEqual((await call('/products/2')).data.stock, 38);
  const tracked = await call(`/orders/${o.data.id}`, { token });
  assert.deepStrictEqual(tracked.data.events.map(e => e.status), ['placed']);
  const adminToken = (await call('/auth/login', { method: 'POST', body: { email: 'admin@shop.test', password: 'admin123' } })).data.token;
  assert.strictEqual((await call(`/admin/orders/${o.data.id}`, { method: 'PATCH', token: adminToken, body: { status: 'packed' } })).status, 200);
  assert.deepStrictEqual((await call(`/orders/${o.data.id}`, { token })).data.events.map(e => e.status), ['placed', 'packed']);
  assert.strictEqual((await call(`/orders/${o.data.id}/cancel`, { method: 'POST', token })).status, 409); // already packed
  assert.strictEqual((await call('/admin/orders', { token })).status, 403);
  const stats = (await call('/admin/stats', { token: adminToken })).data;
  assert.strictEqual(stats.orders, 1);
});

test('cancel restores stock; free delivery over $50', async () => {
  const token = (await call('/auth/login', { method: 'POST', body: { email: 'a@b.co', password: 'password1' } })).data.token;
  const before = (await call('/products/1')).data.stock;
  const o = await call('/orders', { method: 'POST', token, body: { items: [{ productId: 1, quantity: 1 }], address: '1 Main St', slot, card: { number: '4242424242424242' } } });
  assert.strictEqual(o.data.delivery_cents, 0);
  assert.strictEqual((await call('/products/1')).data.stock, before - 1);
  assert.strictEqual((await call(`/orders/${o.data.id}/cancel`, { method: 'POST', token })).status, 200);
  assert.strictEqual((await call('/products/1')).data.stock, before);
});

test('reviews require a purchase and feed ratings', async () => {
  const token = (await call('/auth/login', { method: 'POST', body: { email: 'a@b.co', password: 'password1' } })).data.token;
  assert.strictEqual((await call('/products/3/reviews', { method: 'POST', token, body: { rating: 5 } })).status, 403);
  assert.strictEqual((await call('/products/2/reviews', { method: 'POST', token, body: { rating: 9 } })).status, 400);
  assert.strictEqual((await call('/products/2/reviews', { method: 'POST', token, body: { rating: 4, comment: 'Good' } })).status, 201);
  assert.strictEqual((await call('/products/2/reviews', { method: 'POST', token, body: { rating: 5, comment: 'Great' } })).status, 201); // updates
  const p = (await call('/products/2')).data;
  assert.strictEqual(p.rating, 5); assert.strictEqual(p.review_count, 1);
  assert.ok(p.related.length > 0);
});

test('wishlist, addresses, promos, search filters and suggestions', async () => {
  const token = (await call('/auth/login', { method: 'POST', body: { email: 'a@b.co', password: 'password1' } })).data.token;
  assert.strictEqual((await call('/wishlist/3', { method: 'PUT', token })).status, 204);
  assert.strictEqual((await call('/wishlist', { token })).data.length, 1);
  assert.strictEqual((await call('/wishlist/3', { method: 'DELETE', token })).status, 204);
  assert.strictEqual((await call('/addresses', { method: 'POST', token, body: { label: '', line: 'x', city: '' } })).status, 400);
  const ad = (await call('/addresses', { method: 'POST', token, body: { label: 'Home', line: '12 Nile St', city: 'Assiut' } })).data;
  const o = await call('/orders', { method: 'POST', token, body: { items: [{ productId: 5, quantity: 1 }], addressId: ad.id, slot, card: { number: '4242424242424242' } } });
  assert.strictEqual(o.status, 201);
  assert.match((await call(`/orders/${o.data.id}`, { token })).data.address, /Home: 12 Nile St, Assiut/);
  assert.strictEqual((await call('/promos/validate', { method: 'POST', body: { code: 'NOPE', subtotal: 1000 } })).status, 400);
  assert.strictEqual((await call('/promos/validate', { method: 'POST', body: { code: 'SAVE20', subtotal: 20000 } })).data.discount, 4000);
  const cheap = (await call('/products?sort=price_asc&max=10')).data;
  assert.ok(cheap.length > 0 && cheap.every(p => p.price_cents <= 1000));
  assert.ok(cheap[0].price_cents <= cheap[cheap.length - 1].price_cents);
  assert.ok((await call('/products?deals=1')).data.every(p => p.old_price_cents));
  assert.ok((await call('/suggest?q=key')).data.some(s => s.name === 'Mechanical Keyboard'));
  assert.strictEqual((await call('/categories')).data.length, 5);
});

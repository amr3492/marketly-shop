# Marketly (demo e-commerce store)

React (Vite) client + Node/Express API + SQLite (Node's built-in `node:sqlite`, Node >= 22).

Nine routes: Home, Products (search, category, sort, deals), Product detail (reviews), Cart, 4-step Checkout (address, delivery slot, promo code, mock payment), Orders and order tracking, Account (profile, addresses, wishlist), Admin (products, orders, stats) and Login/Register.

Also: header search with autocomplete, cart drawer, promo codes (WELCOME10, SAVE20 on orders over $100), free delivery over $50 (otherwise $4.99). The payment is a MOCK (Luhn check only, no card data stored). Prices and stock are always checked on the server. Fully responsive (320px phones to wide desktops).

## Run
    cd server && npm install && npm test
    cd ../client && npm install && npm run build
    cd ../server && npm start        # http://localhost:4000 (serves the built client)
    # dev: run the server, then `npm run dev` in client (proxies /api)

Demo admin (seed data only, change before any real use): admin@shop.test / admin123
Set JWT_SECRET in the environment for anything beyond a demo. Test card: 4242 4242 4242 4242.

## Project structure
    server/src/index.js     Starts the server, seeds data, serves client/dist if built
    server/src/app.js       All API routes: auth, products, orders, admin; validation; mock payment (Luhn)
    server/src/db.js        SQLite schema (users, products, orders, order_items) and seed data
    server/src/app.test.js  Backend tests: auth, admin-only writes, checkout, stock, order status
    client/src/main.jsx     React entry (Router + store)
    client/src/App.jsx      Navbar, routes, route protection (login/admin)
    client/src/store.jsx    Global state: auth token/user, cart (persisted in localStorage)
    client/src/api.js       fetch wrapper and money formatting
    client/src/pages/       Home, Products, Product, Cart, Checkout, Orders, Account, Admin, Auth
    client/src/index.css    Styles
API routes: POST /api/auth/register|login, GET /api/auth/me, GET /api/products(?search&category), GET /api/products/:id, POST/PUT/DELETE /api/products (admin), POST/GET /api/orders, GET /api/admin/orders, PATCH /api/admin/orders/:id (admin).
Database: one SQLite file (`shop.db`, path via DB_FILE). Auth: JWT in the Authorization header, bcrypt hashes, role `admin` vs `customer`.

## Deploy (Render free tier)
Node web service, Node 22+ (env NODE_VERSION=22). Build: `cd client && npm install && npm run build && cd ../server && npm install`. Start: `cd server && npm start`. Set JWT_SECRET. The SQLite file lives on the ephemeral disk, so demo data resets when the service restarts.

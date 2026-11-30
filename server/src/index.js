const path = require('path');
const fs = require('fs');
const express = require('express');
const { openDb, seed } = require('./db');
const { createApp } = require('./app');

const db = openDb();
seed(db);
const app = createApp(db);
app.use(require('compression')());

// Serve the built React client (client/dist) from the same server when present.
const dist = path.join(__dirname, '..', '..', 'client', 'dist');
if (fs.existsSync(dist)) {
  app.use(express.static(dist));
  app.get('*', (req, res) => res.sendFile(path.join(dist, 'index.html')));
}
const port = process.env.PORT || 4000;
app.listen(port, () => console.log(`Shop on http://localhost:${port}`));

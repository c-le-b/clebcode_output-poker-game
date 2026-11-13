'use strict';
require('dotenv').config();
const express = require('express');
const path = require('path');
const os = require('os');

const app = express();
app.use(express.json());
app.use(express.static(path.join(__dirname, '..', 'public')));

// API routes
app.use('/api', require('./routes/player').router);
app.use('/api/roulette', require('./routes/roulette'));
app.use('/api/blackjack', require('./routes/blackjack'));
app.use('/api/baccarat', require('./routes/baccarat'));
app.use('/api/craps', require('./routes/craps'));
app.use('/api/videopoker', require('./routes/videopoker'));

app.get('/api/health', (req, res) => res.json({ ok: true }));

// Central error handler -> JSON.
app.use((err, req, res, next) => {
  console.error(err);
  res.status(500).json({ error: 'internal error' });
});

const PORT = parseInt(process.env.PORT || '3000', 10);
const HOST = '0.0.0.0'; // HARD REQUIREMENT: bind to all interfaces for LAN access.

function lanIPs() {
  const nets = os.networkInterfaces();
  const ips = [];
  for (const name of Object.keys(nets)) {
    for (const net of nets[name]) {
      if (net.family === 'IPv4' && !net.internal) ips.push(net.address);
    }
  }
  return ips;
}

if (require.main === module) {
  app.listen(PORT, HOST, () => {
    console.log(`\n🎰  Casino Suite running`);
    console.log(`    Local:   http://localhost:${PORT}`);
    for (const ip of lanIPs()) console.log(`    Network: http://${ip}:${PORT}`);
    console.log(`    Bound to ${HOST}:${PORT} (reachable from other devices on your LAN)\n`);
  });
}

module.exports = app;

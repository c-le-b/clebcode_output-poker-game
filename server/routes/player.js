'use strict';
const express = require('express');
const router = express.Router();
const B = require('../bankroll');

/** Middleware: resolve player from x-token header. */
function auth(req, res, next) {
  const token = req.headers['x-token'] || req.body.token || req.query.token;
  const p = token && B.getPlayerByToken(token);
  if (!p) return res.status(401).json({ error: 'invalid or missing token' });
  req.player = p;
  next();
}

// Create or resume a named profile -> returns token + public player.
router.post('/login', (req, res) => {
  const p = B.getOrCreatePlayer(req.body.name);
  res.json({ player: B.publicPlayer(p) });
});

// Current player snapshot (balance is authoritative here).
router.get('/me', auth, (req, res) => {
  const fresh = B.getPlayerByToken(req.player.token);
  res.json({ player: B.publicPlayer(fresh) });
});

router.get('/history', auth, (req, res) => {
  const limit = Math.min(parseInt(req.query.limit || '50', 10), 200);
  res.json({ history: B.getHistory(req.player.id, limit) });
});

router.get('/stats', auth, (req, res) => {
  const fresh = B.getPlayerByToken(req.player.token);
  res.json({ player: B.publicPlayer(fresh), stats: B.getAllStats(req.player.id) });
});

router.post('/reset', auth, (req, res) => {
  const bal = B.resetBankroll(req.player.id);
  res.json({ balanceCents: bal });
});

module.exports = { router, auth };

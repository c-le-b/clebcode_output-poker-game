'use strict';
/**
 * db.js — SQLite (better-sqlite3) schema + connection.
 * ALL money columns are INTEGER cents. No REAL/FLOAT columns anywhere.
 */
const Database = require('better-sqlite3');
const path = require('path');
const fs = require('fs');

const DB_PATH = process.env.DB_PATH || path.join(__dirname, '..', 'data', 'casino.db');
const STARTING_BANKROLL = parseInt(process.env.STARTING_BANKROLL || '500000', 10); // cents

fs.mkdirSync(path.dirname(DB_PATH), { recursive: true });

const db = new Database(DB_PATH);
db.pragma('journal_mode = WAL');
db.pragma('foreign_keys = ON');

db.exec(`
CREATE TABLE IF NOT EXISTS players (
  id            INTEGER PRIMARY KEY AUTOINCREMENT,
  name          TEXT UNIQUE NOT NULL,
  token         TEXT UNIQUE NOT NULL,
  balance_cents INTEGER NOT NULL,             -- INTEGER cents, single wallet
  total_wagered INTEGER NOT NULL DEFAULT 0,
  total_won     INTEGER NOT NULL DEFAULT 0,
  total_lost    INTEGER NOT NULL DEFAULT 0,
  created_at    INTEGER NOT NULL,
  updated_at    INTEGER NOT NULL
);

CREATE TABLE IF NOT EXISTS game_stats (
  player_id     INTEGER NOT NULL,
  game          TEXT NOT NULL,                -- roulette|blackjack|baccarat|craps|videopoker
  hands_played  INTEGER NOT NULL DEFAULT 0,
  wins          INTEGER NOT NULL DEFAULT 0,
  losses        INTEGER NOT NULL DEFAULT 0,
  pushes        INTEGER NOT NULL DEFAULT 0,
  biggest_win   INTEGER NOT NULL DEFAULT 0,   -- cents
  biggest_loss  INTEGER NOT NULL DEFAULT 0,   -- cents
  wagered       INTEGER NOT NULL DEFAULT 0,
  won           INTEGER NOT NULL DEFAULT 0,
  PRIMARY KEY (player_id, game),
  FOREIGN KEY (player_id) REFERENCES players(id)
);

CREATE TABLE IF NOT EXISTS history (
  id            INTEGER PRIMARY KEY AUTOINCREMENT,
  player_id     INTEGER NOT NULL,
  ts            INTEGER NOT NULL,
  game          TEXT NOT NULL,
  bet_cents     INTEGER NOT NULL,             -- total staked this round
  return_cents  INTEGER NOT NULL,             -- total returned this round
  net_cents     INTEGER NOT NULL,             -- return - bet
  balance_after INTEGER NOT NULL,             -- wallet after resolution
  detail        TEXT,                         -- JSON summary of the round
  FOREIGN KEY (player_id) REFERENCES players(id)
);

CREATE INDEX IF NOT EXISTS idx_history_player ON history(player_id, ts DESC);
`);

module.exports = { db, DB_PATH, STARTING_BANKROLL };

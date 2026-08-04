import initSqlJs from 'sql.js';
import wasmUrl from 'sql.js/dist/sql-wasm.wasm?url';

const DB_KEY = 'voidStrikerSqlDb.v1';
const LEGACY_DB_KEY = 'voidStrikerDb.v1';
const SESSION_KEY = 'voidStrikerSession.v1';

const DEFAULT_DB = {
  users: []
};

let sqlDb = null;
let sqlPromise = null;

function normalizeUsername(username) {
  return String(username || '').trim();
}

function normalizeEmail(email) {
  return String(email || '').trim().toLowerCase();
}

function createId() {
  if (crypto.randomUUID) return crypto.randomUUID();
  return 'user-' + Date.now().toString(36) + '-' + Math.random().toString(36).slice(2);
}

function createSalt() {
  const bytes = new Uint8Array(16);
  crypto.getRandomValues(bytes);
  return Array.from(bytes, function (b) { return b.toString(16).padStart(2, '0'); }).join('');
}

async function sha256(text) {
  const data = new TextEncoder().encode(text);
  const hash = await crypto.subtle.digest('SHA-256', data);
  return Array.from(new Uint8Array(hash), function (b) { return b.toString(16).padStart(2, '0'); }).join('');
}

function uint8ArrayToBase64(bytes) {
  let binary = '';
  bytes.forEach(function (b) { binary += String.fromCharCode(b); });
  return btoa(binary);
}

function base64ToUint8Array(base64) {
  const binary = atob(base64);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i += 1) bytes[i] = binary.charCodeAt(i);
  return bytes;
}

function publicUser(row) {
  if (!row) return null;
  return {
    id: row.id,
    username: row.username,
    email: row.email,
    progress: row.progress,
    createdAt: row.created_at,
    updatedAt: row.updated_at
  };
}

async function ensureDb() {
  if (sqlDb) return sqlDb;
  if (!sqlPromise) {
    sqlPromise = (async function () {
      const SQL = await initSqlJs({ locateFile: function () { return wasmUrl; } });
      const persisted = localStorage.getItem(DB_KEY);
      const legacy = localStorage.getItem(LEGACY_DB_KEY);
      sqlDb = persisted ? new SQL.Database(base64ToUint8Array(persisted)) : new SQL.Database();

      sqlDb.exec(`
        CREATE TABLE IF NOT EXISTS users (
          id TEXT PRIMARY KEY,
          username TEXT NOT NULL,
          email TEXT NOT NULL UNIQUE,
          salt TEXT NOT NULL,
          password_hash TEXT NOT NULL,
          progress_json TEXT NOT NULL,
          created_at TEXT NOT NULL,
          updated_at TEXT NOT NULL
        );
      `);

      if (!persisted && legacy) {
        try {
          const imported = JSON.parse(legacy);
          if (imported && Array.isArray(imported.users)) {
            for (const user of imported.users) {
              const progress = user.progress || {};
              sqlDb.run(
                'INSERT INTO users (id, username, email, salt, password_hash, progress_json, created_at, updated_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?)',
                [user.id, user.username, user.email, user.salt, user.passwordHash, JSON.stringify(progress), user.createdAt, user.updatedAt]
              );
            }
            await persistDb();
          }
        } catch (e) {}
      }

      await persistDb();
      return sqlDb;
    })();
  }
  return sqlPromise;
}

async function persistDb() {
  const db = await ensureDb();
  const bytes = db.export();
  localStorage.setItem(DB_KEY, uint8ArrayToBase64(bytes));
}

async function getUserByEmail(email) {
  const db = await ensureDb();
  const stmt = db.prepare('SELECT id, username, email, salt, password_hash AS passwordHash, progress_json AS progressJson, created_at AS createdAt, updated_at AS updatedAt FROM users WHERE email = ? LIMIT 1');
  try {
    const row = stmt.getAsObject([email]);
    if (!row || !row.id) return null;
    return {
      id: row.id,
      username: row.username,
      email: row.email,
      salt: row.salt,
      passwordHash: row.passwordHash,
      progress: JSON.parse(row.progressJson || '{}'),
      createdAt: row.createdAt,
      updatedAt: row.updatedAt
    };
  } finally {
    stmt.free();
  }
}

async function getUserById(id) {
  const db = await ensureDb();
  const stmt = db.prepare('SELECT id, username, email, salt, password_hash AS passwordHash, progress_json AS progressJson, created_at AS createdAt, updated_at AS updatedAt FROM users WHERE id = ? LIMIT 1');
  try {
    const row = stmt.getAsObject([id]);
    if (!row || !row.id) return null;
    return {
      id: row.id,
      username: row.username,
      email: row.email,
      salt: row.salt,
      passwordHash: row.passwordHash,
      progress: JSON.parse(row.progressJson || '{}'),
      createdAt: row.createdAt,
      updatedAt: row.updatedAt
    };
  } finally {
    stmt.free();
  }
}

(function () {
  window.GameDb = {
    defaults: DEFAULT_DB,

    async getCurrentUser() {
      const currentId = localStorage.getItem(SESSION_KEY);
      if (!currentId) return null;
      const user = await getUserById(currentId);
      return publicUser(user);
    },

    async signUp(account) {
      const username = normalizeUsername(account.username);
      const email = normalizeEmail(account.email);
      const password = String(account.password || '');

      if (username.length < 3) throw new Error('Pilot name must be at least 3 characters.');
      if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) throw new Error('Enter a valid email address.');
      if (password.length < 6) throw new Error('Password must be at least 6 characters.');

      await ensureDb();
      const existing = await getUserByEmail(email);
      if (existing) throw new Error('An account already exists for that email.');

      const salt = createSalt();
      const now = new Date().toISOString();
      const user = {
        id: createId(),
        username: username,
        email: email,
        salt: salt,
        passwordHash: await sha256(salt + password),
        progress: {
          unlockedLevel: 1,
          selectedPlayer: 0,
          selectedMap: 0,
          settings: null
        },
        createdAt: now,
        updatedAt: now
      };

      const db = await ensureDb();
      db.run(
        'INSERT INTO users (id, username, email, salt, password_hash, progress_json, created_at, updated_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?)',
        [user.id, user.username, user.email, user.salt, user.passwordHash, JSON.stringify(user.progress), user.createdAt, user.updatedAt]
      );
      await persistDb();
      localStorage.setItem(SESSION_KEY, user.id);
      return publicUser(user);
    },

    async signIn(credentials) {
      const email = normalizeEmail(credentials.email);
      const password = String(credentials.password || '');
      const user = await getUserByEmail(email);

      if (!user) throw new Error('No account found for that email.');
      if (user.passwordHash !== await sha256(user.salt + password)) {
        throw new Error('Incorrect password.');
      }

      localStorage.setItem(SESSION_KEY, user.id);
      return publicUser(user);
    },

    signOut: function () {
      localStorage.removeItem(SESSION_KEY);
    },

    async saveProgress(userId, progress) {
      const db = await ensureDb();
      const current = await getUserById(userId);
      if (!current) return null;

      const nextProgress = Object.assign({}, current.progress, progress);
      const updatedAt = new Date().toISOString();
      db.run(
        'UPDATE users SET progress_json = ?, updated_at = ? WHERE id = ?',
        [JSON.stringify(nextProgress), updatedAt, userId]
      );
      await persistDb();
      return publicUser({
        id: current.id,
        username: current.username,
        email: current.email,
        progress: nextProgress,
        created_at: current.createdAt,
        updated_at: updatedAt
      });
    }
  };
})();

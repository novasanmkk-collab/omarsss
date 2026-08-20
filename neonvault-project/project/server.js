/**
 * server.js
 * Neon Skins Marketplace — order intake + admin fulfillment server.
 *
 * - Orders live in memory (orders.json snapshot on disk for restart safety).
 * - Accounts live in accounts.txt, grouped under [TAG] headers.
 * - Admin password is checked ONLY here, server-side. The client never
 *   receives the password back, and the admin page renders no logic
 *   that would let devtools bypass the check — every privileged action
 *   requires a session token minted by this server after a correct
 *   password POST.
 */

const express = require("express");
const fs = require("fs");
const fsp = fs.promises;
const path = require("path");
const crypto = require("crypto");
const { randomUUID } = require("crypto");

const app = express();
const PORT = process.env.PORT || 3000;

// ---------------------------------------------------------------------------
// Config
// ---------------------------------------------------------------------------
const ADMIN_PASSWORD = process.env.ADMIN_PASSWORD || "ksasa";
const ACCOUNTS_FILE = path.join(__dirname, "accounts.txt");
const ORDERS_SNAPSHOT_FILE = path.join(__dirname, "orders.json");
const SESSION_TTL_MS = 8 * 60 * 60 * 1000; // 8 hours

const PACKAGES = {
  "100": { tag: "100_SKINS", labelAr: "100 سكن", labelEn: "100 Skins" },
  "200": { tag: "200_SKINS", labelAr: "200 سكن", labelEn: "200 Skins" },
  "300": { tag: "300_SKINS", labelAr: "300 سكن", labelEn: "300 Skins" },
  "1000": { tag: "1000_SKINS", labelAr: "1000 سكن", labelEn: "1000 Skins" },
};

app.use(express.json());
app.use(express.static(path.join(__dirname, "public")));

// ---------------------------------------------------------------------------
// In-memory state
// ---------------------------------------------------------------------------
/** @type {Map<string, Order>} */
const orders = new Map();

/** @type {Map<string, {createdAt: number, expiresAt: number}>} */
const sessions = new Map();

function loadOrdersSnapshot() {
  try {
    if (fs.existsSync(ORDERS_SNAPSHOT_FILE)) {
      const raw = fs.readFileSync(ORDERS_SNAPSHOT_FILE, "utf8");
      const arr = JSON.parse(raw);
      for (const o of arr) orders.set(o.id, o);
    }
  } catch (err) {
    console.error("[orders] failed to load snapshot:", err.message);
  }
}

let saveQueued = false;
function saveOrdersSnapshot() {
  if (saveQueued) return;
  saveQueued = true;
  setImmediate(() => {
    saveQueued = false;
    const arr = Array.from(orders.values());
    fs.writeFile(ORDERS_SNAPSHOT_FILE, JSON.stringify(arr, null, 2), (err) => {
      if (err) console.error("[orders] snapshot save failed:", err.message);
    });
  });
}

loadOrdersSnapshot();

// ---------------------------------------------------------------------------
// Accounts pool — parse / serialize accounts.txt, with a write lock so two
// concurrent "accept" clicks can never hand out the same account.
// ---------------------------------------------------------------------------
let fileQueue = Promise.resolve();
function withFileLock(fn) {
  const run = fileQueue.then(fn, fn);
  fileQueue = run.then(
    () => undefined,
    () => undefined
  );
  return run;
}

function parseAccountsText(text) {
  const lines = text.split(/\r?\n/);
  const blocks = [];
  let current = null;
  for (const rawLine of lines) {
    const line = rawLine.trim();
    if (!line) continue;
    if (line.startsWith("[") && line.endsWith("]")) {
      current = { tag: line.slice(1, -1), accounts: [] };
      blocks.push(current);
    } else if (current) {
      current.accounts.push(line);
    }
  }
  return blocks;
}

function serializeBlocks(blocks) {
  return (
    blocks
      .map((b) => `[${b.tag}]\n${b.accounts.join("\n")}`)
      .join("\n\n") + "\n"
  );
}

async function readAccountBlocks() {
  let text;
  try {
    text = await fsp.readFile(ACCOUNTS_FILE, "utf8");
  } catch (err) {
    if (err.code === "ENOENT") return [];
    throw err;
  }
  return parseAccountsText(text);
}

/** Returns { tag: count } stock map. */
async function getStock() {
  const blocks = await readAccountBlocks();
  const stock = {};
  for (const key of Object.keys(PACKAGES)) stock[key] = 0;
  for (const b of blocks) {
    const key = Object.keys(PACKAGES).find((k) => PACKAGES[k].tag === b.tag);
    if (key) stock[key] = b.accounts.length;
  }
  return stock;
}

/**
 * Pulls the first available account under `tag`, removes it from the file,
 * and rewrites accounts.txt immediately. Returns null if none available.
 */
function pullAccount(tag) {
  return withFileLock(async () => {
    const blocks = await readAccountBlocks();
    const block = blocks.find((b) => b.tag === tag);
    if (!block || block.accounts.length === 0) return null;
    const account = block.accounts.shift();
    await fsp.writeFile(ACCOUNTS_FILE, serializeBlocks(blocks), "utf8");
    return account;
  });
}

// ---------------------------------------------------------------------------
// Admin auth
// ---------------------------------------------------------------------------
function requireAdmin(req, res, next) {
  const header = req.headers.authorization || "";
  const token = header.startsWith("Bearer ") ? header.slice(7) : null;
  const session = token ? sessions.get(token) : null;
  if (!session || session.expiresAt < Date.now()) {
    if (token) sessions.delete(token);
    return res.status(401).json({ error: "unauthorized" });
  }
  next();
}

// periodically sweep expired sessions
setInterval(() => {
  const now = Date.now();
  for (const [token, s] of sessions) {
    if (s.expiresAt < now) sessions.delete(token);
  }
}, 60 * 1000).unref();

// ---------------------------------------------------------------------------
// Public API — customer order flow
// ---------------------------------------------------------------------------
app.post("/api/orders", (req, res) => {
  const { orderNumber, package: pkg, contact } = req.body || {};

  if (
    typeof orderNumber !== "string" ||
    !orderNumber.trim() ||
    typeof contact !== "string" ||
    !contact.trim() ||
    typeof pkg !== "string" ||
    !PACKAGES[pkg]
  ) {
    return res.status(400).json({ error: "invalid_input" });
  }

  const id = randomUUID();
  const order = {
    id,
    orderNumber: orderNumber.trim(),
    packageKey: pkg,
    packageTag: PACKAGES[pkg].tag,
    contact: contact.trim(),
    status: "pending", // pending | approved | rejected
    account: null,
    createdAt: Date.now(),
    decidedAt: null,
  };
  orders.set(id, order);
  saveOrdersSnapshot();

  res.status(201).json({ id });
});

app.get("/api/orders/:id", (req, res) => {
  const order = orders.get(req.params.id);
  if (!order) return res.status(404).json({ error: "not_found" });
  res.json({
    id: order.id,
    status: order.status,
    packageKey: order.packageKey,
    account: order.status === "approved" ? order.account : null,
  });
});

// ---------------------------------------------------------------------------
// Admin API
// ---------------------------------------------------------------------------
app.post("/api/admin/login", (req, res) => {
  const { password } = req.body || {};
  // Constant-time-ish compare to avoid trivial timing leaks.
  const ok =
    typeof password === "string" &&
    password.length === ADMIN_PASSWORD.length &&
    crypto.timingSafeEqual(Buffer.from(password), Buffer.from(ADMIN_PASSWORD));

  if (!ok) {
    return res.status(401).json({ error: "invalid_password" });
  }

  const token = crypto.randomBytes(32).toString("hex");
  sessions.set(token, {
    createdAt: Date.now(),
    expiresAt: Date.now() + SESSION_TTL_MS,
  });
  res.json({ token, expiresIn: SESSION_TTL_MS });
});

app.post("/api/admin/logout", requireAdmin, (req, res) => {
  const token = req.headers.authorization.slice(7);
  sessions.delete(token);
  res.json({ success: true });
});

app.get("/api/admin/orders", requireAdmin, async (req, res) => {
  const stock = await getStock();
  const list = Array.from(orders.values())
    .sort((a, b) => b.createdAt - a.createdAt)
    .map((o) => ({
      id: o.id,
      orderNumber: o.orderNumber,
      packageKey: o.packageKey,
      contact: o.contact,
      status: o.status,
      createdAt: o.createdAt,
    }));
  res.json({ orders: list, stock });
});

app.post("/api/admin/orders/:id/accept", requireAdmin, async (req, res) => {
  const order = orders.get(req.params.id);
  if (!order) return res.status(404).json({ error: "not_found" });
  if (order.status !== "pending") {
    return res.status(409).json({ error: "already_decided" });
  }

  const account = await pullAccount(order.packageTag);
  if (!account) {
    return res.status(409).json({ error: "out_of_stock" });
  }

  order.status = "approved";
  order.account = account;
  order.decidedAt = Date.now();
  saveOrdersSnapshot();

  res.json({ success: true, account });
});

app.post("/api/admin/orders/:id/reject", requireAdmin, (req, res) => {
  const order = orders.get(req.params.id);
  if (!order) return res.status(404).json({ error: "not_found" });
  if (order.status !== "pending") {
    return res.status(409).json({ error: "already_decided" });
  }
  order.status = "rejected";
  order.decidedAt = Date.now();
  saveOrdersSnapshot();
  res.json({ success: true });
});

// ---------------------------------------------------------------------------
app.listen(PORT, () => {
  console.log(`Neon Skins Marketplace running on http://localhost:${PORT}`);
  console.log(`Admin password is set via ADMIN_PASSWORD env (default: ksasa)`);
});

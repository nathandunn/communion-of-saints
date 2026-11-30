// Communion of Saints — game server for remote play.
// Serves the page, signs people in (Google or an emailed link), keeps each game in SQLite,
// runs the shared game logic (src/core.js) so hands stay hidden, pushes live updates over
// Server-Sent Events, and emails people when a game needs them. No npm dependencies.
import http from "node:http";
import fs from "node:fs";
import path from "node:path";
import crypto from "node:crypto";
import vm from "node:vm";
import { DatabaseSync } from "node:sqlite";

const ROOT = path.resolve(path.dirname(new URL(import.meta.url).pathname), "..");
const env = process.env;
const CFG = {
  port: +env.PORT || 8080,
  data: env.DATA_DIR || "/data",
  url: (env.PUBLIC_URL || "http://localhost:8080").replace(/\/$/, ""),
  from: env.MAIL_FROM || "Communion of Saints <noreply@precogsoftwareservices.com>",
  google: env.GOOGLE_CLIENT_ID || "",
  googleCerts: env.GOOGLE_CERTS_URL || "https://www.googleapis.com/oauth2/v3/certs",
  sesKey: env.SES_ACCESS_KEY_ID || "", sesSecret: env.SES_SECRET_ACCESS_KEY || "", sesRegion: env.SES_REGION || "us-west-2",
  mailLog: env.MAIL_LOG || "",
};
const DAY = 864e5, now = () => Date.now();

/* ---------- storage ---------- */
fs.mkdirSync(CFG.data, { recursive: true });
const db = new DatabaseSync(path.join(CFG.data, "cos.db"));
db.exec(`PRAGMA journal_mode=WAL;
CREATE TABLE IF NOT EXISTS users(id INTEGER PRIMARY KEY, email TEXT UNIQUE NOT NULL, name TEXT, notify INTEGER NOT NULL DEFAULT 1, created INTEGER NOT NULL);
CREATE TABLE IF NOT EXISTS sessions(hash TEXT PRIMARY KEY, user_id INTEGER NOT NULL, expires INTEGER NOT NULL);
CREATE TABLE IF NOT EXISTS logins(hash TEXT PRIMARY KEY, email TEXT NOT NULL, next TEXT, expires INTEGER NOT NULL, used INTEGER NOT NULL DEFAULT 0);
CREATE TABLE IF NOT EXISTS games(id TEXT PRIMARY KEY, owner INTEGER NOT NULL, state TEXT NOT NULL, ver INTEGER NOT NULL, created INTEGER NOT NULL, updated INTEGER NOT NULL);
CREATE TABLE IF NOT EXISTS seats(game TEXT NOT NULL, seat INTEGER NOT NULL, kind TEXT NOT NULL, email TEXT, user_id INTEGER, notified TEXT, PRIMARY KEY(game, seat));
CREATE INDEX IF NOT EXISTS seats_user ON seats(user_id);
CREATE INDEX IF NOT EXISTS seats_email ON seats(email);
CREATE TABLE IF NOT EXISTS mail(to_addr TEXT NOT NULL, kind TEXT NOT NULL, at INTEGER NOT NULL);`);
const q = sql => { const st = db.prepare(sql); return { get: (...a) => st.get(...a), all: (...a) => st.all(...a), run: (...a) => st.run(...a) }; };
const Q = {
  userById: q("SELECT * FROM users WHERE id=?"), userByEmail: q("SELECT * FROM users WHERE email=?"),
  addUser: q("INSERT INTO users(email,name,created) VALUES(?,?,?)"), setUser: q("UPDATE users SET name=?, notify=? WHERE id=?"),
  addSession: q("INSERT INTO sessions(hash,user_id,expires) VALUES(?,?,?)"), session: q("SELECT * FROM sessions WHERE hash=? AND expires>?"),
  dropSession: q("DELETE FROM sessions WHERE hash=?"), oldSessions: q("DELETE FROM sessions WHERE expires<?"),
  addLogin: q("INSERT INTO logins(hash,email,next,expires) VALUES(?,?,?,?)"), login: q("SELECT * FROM logins WHERE hash=?"),
  useLogin: q("UPDATE logins SET used=1 WHERE hash=? AND used=0"), oldLogins: q("DELETE FROM logins WHERE expires<?"),
  game: q("SELECT * FROM games WHERE id=?"), addGame: q("INSERT INTO games(id,owner,state,ver,created,updated) VALUES(?,?,?,1,?,?)"),
  saveGame: q("UPDATE games SET state=?, ver=ver+1, updated=? WHERE id=?"), gamesMadeSince: q("SELECT COUNT(*) n FROM games WHERE owner=? AND created>?"),
  seats: q("SELECT * FROM seats WHERE game=? ORDER BY seat"), addSeat: q("INSERT INTO seats(game,seat,kind,email,user_id) VALUES(?,?,?,?,?)"),
  claim: q("UPDATE seats SET user_id=? WHERE email=? AND user_id IS NULL AND game NOT IN (SELECT game FROM seats WHERE user_id=?)"),
  takeSeat: q("UPDATE seats SET user_id=? WHERE game=? AND seat=? AND kind='human' AND email IS NULL AND user_id IS NULL"),
  notified: q("UPDATE seats SET notified=? WHERE game=? AND seat=?"),
  myGames: q("SELECT g.*, s.seat FROM seats s JOIN games g ON g.id=s.game WHERE s.user_id=? ORDER BY g.updated DESC LIMIT 100"),
  addMail: q("INSERT INTO mail(to_addr,kind,at) VALUES(?,?,?)"), mailSince: q("SELECT COUNT(*) n FROM mail WHERE to_addr=? AND kind=? AND at>?"),
  oldMail: q("DELETE FROM mail WHERE at<?"),
};
setInterval(() => { const t = now(); Q.oldSessions.run(t); Q.oldLogins.run(t); Q.oldMail.run(t - 2 * DAY); }, 36e5).unref();

/* ---------- the shared game logic, run in its own context ---------- */
const CARDS = JSON.parse(fs.readFileSync(path.join(ROOT, "src/cards.json"), "utf8"));
const engine = vm.createContext({ console });
vm.runInContext(`const CARDS = ${JSON.stringify(CARDS)};\n${fs.readFileSync(path.join(ROOT, "src/core.js"), "utf8")}\nfunction render(){}`, engine, { filename: "core.js" });
function withGame(state, fn) { engine.S = state; try { return fn(engine); } finally { engine.S = null; } }
const PRESETS = vm.runInContext("PRESETS", engine);
const TOKENS = new Set(CARDS.filter(c => c.tok).map(c => c.n));
const alive = st => st.players.filter(p => p.life > 0);

/* ---------- helpers ---------- */
const sha = x => crypto.createHash("sha256").update(x).digest("hex");
const token = () => crypto.randomBytes(32).toString("base64url");
const gameId = () => { const a = "abcdefghjkmnpqrstuvwxyz23456789"; let s = ""; for (const b of crypto.randomBytes(12)) s += a[b % a.length]; return s; };
const EMAIL = /^[^\s@<>()",;:]{1,64}@[a-z0-9-]+(\.[a-z0-9-]+)+$/;
const normEmail = e => String(e || "").trim().toLowerCase();
const html = s => String(s).replace(/[&<>"']/g, m => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[m]));
const cleanName = s => String(s || "").replace(/[\u0000-\u001f<>]/g, "").trim().slice(0, 18);
class HttpError extends Error { constructor(status, msg) { super(msg); this.status = status; } }
const bad = (s, m) => { throw new HttpError(s, m); };

/* ---------- mail ---------- */
async function sendMail(to, kind, subject, text) {
  const body = `<div style="font-family:Georgia,serif;font-size:16px;line-height:1.5;color:#1d2a55">${html(text).replace(/(https?:\/\/[^\s]+)/g, '<a href="$1">$1</a>').replace(/\n/g, "<br>")}</div>`;
  Q.addMail.run(to, kind, now());
  if (CFG.mailLog) fs.appendFileSync(CFG.mailLog, JSON.stringify({ to, kind, subject, text }) + "\n");
  if (!CFG.sesKey) { console.log(`[mail not sent: SES not configured] ${kind} -> ${to}: ${subject}`); return; }
  const host = `email.${CFG.sesRegion}.amazonaws.com`, p = "/v2/email/outbound-emails";
  const payload = JSON.stringify({ FromEmailAddress: CFG.from, Destination: { ToAddresses: [to] },
    Content: { Simple: { Subject: { Data: subject, Charset: "UTF-8" }, Body: { Text: { Data: text, Charset: "UTF-8" }, Html: { Data: body, Charset: "UTF-8" } } } } });
  const t = new Date().toISOString().replace(/[:-]|\.\d{3}/g, ""), d = t.slice(0, 8);
  const hmac = (k, x) => crypto.createHmac("sha256", k).update(x).digest();
  const canon = ["POST", p, "", `content-type:application/json\nhost:${host}\nx-amz-date:${t}\n`, "content-type;host;x-amz-date", sha(payload)].join("\n");
  const scope = `${d}/${CFG.sesRegion}/ses/aws4_request`;
  let k = hmac("AWS4" + CFG.sesSecret, d); k = hmac(k, CFG.sesRegion); k = hmac(k, "ses"); k = hmac(k, "aws4_request");
  const sig = crypto.createHmac("sha256", k).update(["AWS4-HMAC-SHA256", t, scope, sha(canon)].join("\n")).digest("hex");
  const r = await fetch(`https://${host}${p}`, { method: "POST", body: payload, headers: { "content-type": "application/json", "x-amz-date": t,
    authorization: `AWS4-HMAC-SHA256 Credential=${CFG.sesKey}/${scope}, SignedHeaders=content-type;host;x-amz-date, Signature=${sig}` } });
  if (!r.ok) throw new Error(`SES ${r.status}: ${(await r.text()).slice(0, 300)}`);
}
const mailQuietly = (...a) => sendMail(...a).catch(e => console.error("mail failed:", a[0], a[1], e.message));
const link = id => `${CFG.url}/#game-${id}`;

/* ---------- Google sign-in ---------- */
let jwks = { keys: [], at: 0 };
async function googleKey(kid) {
  for (let pass = 0; pass < 2; pass++) {
    if (pass || !jwks.keys.length || now() - jwks.at > 36e5) { const r = await fetch(CFG.googleCerts); if (!r.ok) bad(502, "Google could not be reached. Try again."); jwks = { keys: (await r.json()).keys || [], at: now() }; }
    const k = jwks.keys.find(x => x.kid === kid); if (k) return k;
  }
  bad(401, "That Google sign-in could not be checked.");
}
async function verifyGoogle(cred) {
  const parts = String(cred || "").split("."); if (parts.length !== 3) bad(400, "That Google sign-in was malformed.");
  let h, p; try { h = JSON.parse(Buffer.from(parts[0], "base64url")); p = JSON.parse(Buffer.from(parts[1], "base64url")); } catch { bad(400, "That Google sign-in was malformed."); }
  if (h.alg !== "RS256") bad(401, "That Google sign-in could not be checked.");
  const key = crypto.createPublicKey({ key: await googleKey(h.kid), format: "jwk" });
  if (!crypto.verify("RSA-SHA256", Buffer.from(parts[0] + "." + parts[1]), key, Buffer.from(parts[2], "base64url"))) bad(401, "That Google sign-in could not be checked.");
  if (!["accounts.google.com", "https://accounts.google.com"].includes(p.iss) || p.aud !== CFG.google || !(p.exp * 1000 > now())) bad(401, "That Google sign-in has expired or is not for this game.");
  if (p.email_verified !== true || !EMAIL.test(normEmail(p.email))) bad(401, "Your Google account has no verified email address.");
  return { email: normEmail(p.email), name: cleanName(p.given_name || p.name || "") };
}

/* ---------- accounts and sessions ---------- */
function userFor(email, name) {
  let u = Q.userByEmail.get(email);
  if (!u) { Q.addUser.run(email, name || cleanName(email.split("@")[0]), now()); u = Q.userByEmail.get(email); }
  return u;
}
function startSession(res, user) {
  const t = token(); Q.addSession.run(sha(t), user.id, now() + 30 * DAY);
  res.setHeader("Set-Cookie", `cos_s=${t}; Path=/; Max-Age=${30 * 86400}; HttpOnly; SameSite=Lax${CFG.url.startsWith("https") ? "; Secure" : ""}`);
}
function sessionUser(req) {
  const m = /(?:^|;\s*)cos_s=([A-Za-z0-9_-]{20,})/.exec(req.headers.cookie || ""); if (!m) return null;
  const s = Q.session.get(sha(m[1]), now()); if (!s) return null;
  const u = Q.userById.get(s.user_id); if (u) u.sessionHash = sha(m[1]); return u || null;
}
const pubUser = u => ({ email: u.email, name: u.name, notify: !!u.notify });
const claimSeats = u => Q.claim.run(u.id, u.email, u.id);

/* ---------- games ---------- */
const load = id => { const g = Q.game.get(id); if (!g) bad(404, "There is no game at that link."); g.st = JSON.parse(g.state); g.seats = Q.seats.all(id); return g; };
function viewFor(g, pi) {
  const st = g.st;
  const players = st.players.map((p, i) => {
    const s = g.seats[i], o = JSON.parse(JSON.stringify(p));
    o.libN = p.lib.length; o.lib = []; o.handN = p.hand.length; if (i !== pi) o.hand = [];
    o.joined = !!(p.ai || s.user_id); o.open = s.kind === "human" && !s.email && !s.user_id; o.you = i === pi;
    return o;
  });
  return { id: g.id, ver: g.ver, me: pi, players, turn: st.turn, round: st.round, log: st.log.slice(0, 80), pend: st.pend || null, first: st.first, link: link(g.id) };
}
function statusFor(g, pi) {
  const st = g.st, a = alive(st);
  if (a.length <= 1) return { text: a[0] ? (a[0] === st.players[pi] ? "You won" : `${a[0].name} won`) : "No winner", mine: false, over: true };
  if (st.players[pi].life <= 0) return { text: "You are out", mine: false };
  if (st.pend) return st.pend.di === pi ? { text: "Your block", mine: true } : { text: `${st.players[st.pend.di].name} is blocking`, mine: false };
  return st.turn === pi ? { text: "Your turn", mine: true } : { text: `${st.players[st.turn].name}'s turn`, mine: false };
}
function save(g) {
  delete g.st.turnLog; g.st.sheet = null;
  Q.saveGame.run(JSON.stringify(g.st), now(), g.id); g.ver += 1;
  broadcast(g.id, g.ver); notify(g);
}
function notify(g) {
  const st = g.st, a = alive(st), names = st.players.map(p => p.name);
  for (const s of g.seats) {
    if (s.kind !== "human" || !s.user_id) continue;
    const p = st.players[s.seat]; let key = null, subj, text;
    const others = names.filter((_, i) => i !== s.seat).join(", ");
    if (a.length <= 1) { key = "over"; const w = a[0]?.name || "No one"; subj = w === p.name ? "You won at Communion of Saints" : `${w} won your Communion of Saints game`;
      text = `The game against ${others} is over: ${w === p.name ? "you won" : w + " won"} after ${st.round} rounds.\n\nSee the table and the log: ${link(g.id)}`; }
    else if (p.life <= 0) key = "out";
    else if (st.pend && st.pend.di === s.seat) { const att = st.players[st.pend.ai]; key = `block:${st.round}:${st.turn}:${st.pend.att.join(",")}`;
      subj = `${att.name} attacks you in Communion of Saints`; text = `${att.name} attacks you with ${st.pend.att.length === 1 ? "a creature" : st.pend.att.length + " creatures"}. Choose your blockers to go on: ${link(g.id)}`; }
    else if (st.turn === s.seat && !st.pend) { key = `turn:${st.round}:${s.seat}`; subj = "Your turn in Communion of Saints";
      text = `It is your turn (round ${st.round}) in your game against ${others}.\n\nPlay: ${link(g.id)}`; }
    if (!key || key === s.notified) continue;
    Q.notified.run(key, g.id, s.seat); s.notified = key;
    const u = Q.userById.get(s.user_id);
    if (!subj || !u || !u.notify || watching(g.id, u.id)) continue;
    mailQuietly(u.email, "notice", subj, text + `\n\nTo stop these emails, untick "Email me" on your games page: ${CFG.url}/#my-games`);
  }
}
function createGame(u, body) {
  if (Q.gamesMadeSince.get(u.id, now() - DAY).n >= 30) bad(429, "You have started 30 games today. Try again tomorrow.");
  const seats = Array.isArray(body.seats) ? body.seats : [];
  if (seats.length < 2 || seats.length > 4) bad(400, "A game has two to four seats.");
  const emails = new Set();
  const plan = seats.map((s, i) => {
    const kind = i === 0 ? "you" : s.kind === "ai" ? "ai" : "human";
    const cols = [..."WUBRG"].filter(k => String(s.cols || "").includes(k)).join("");
    if (cols.length < 1 || cols.length > 2) bad(400, `Seat ${i + 1} needs one or two colours.`);
    let email = null;
    if (kind === "human" && s.email) { email = normEmail(s.email); if (!EMAIL.test(email)) bad(400, `Seat ${i + 1} has an email address that does not look right.`);
      if (email === u.email || emails.has(email)) bad(400, "Each person can hold only one seat."); emails.add(email); }
    const preset = PRESETS[s.preset] ? s.preset : "abbot";
    const t = {}; for (const k of ["zeal", "prud", "amb", "wrath"]) { const v = s.t && +s.t[k]; t[k] = Number.isFinite(v) ? Math.min(1, Math.max(0, v)) : PRESETS[preset].t[k]; }
    const name = cleanName(s.name) || (kind === "you" ? u.name : kind === "ai" ? PRESETS[preset].name : email ? cleanName(email.split("@")[0]) : `Player ${i + 1}`) || `Player ${i + 1}`;
    return { kind, cols, email, preset, t, name };
  });
  const st = { online: true, view: "game", players: [], turn: 0, round: 1, log: [], sheet: null, uid: 1,
    setup: { n: plan.length, seats: plan.map(p => ({ name: p.name, cols: p.cols, kind: p.kind === "ai" ? "ai" : "human", preset: p.preset, t: p.t })) } };
  withGame(st, c => { c.startGame(); c.advance(); });
  delete st.setup;
  const id = gameId(), t = now();
  db.exec("BEGIN");
  try {
    Q.addGame.run(id, u.id, JSON.stringify(st), t, t);
    plan.forEach((p, i) => { const owner = p.kind === "you" ? u.id : p.email ? Q.userByEmail.get(p.email)?.id ?? null : null;
      Q.addSeat.run(id, i, p.kind === "you" ? "human" : p.kind, p.email, owner); });
    db.exec("COMMIT");
  } catch (e) { db.exec("ROLLBACK"); throw e; }
  const others = plan.map(p => p.name);
  for (const p of plan) if (p.email) mailQuietly(p.email, "invite", `${u.name || u.email} invites you to a game of Communion of Saints`,
    `${u.name || u.email} has dealt you into a game of Communion of Saints, a card game of saints, angels and sacraments.\n\nThe table: ${others.join(", ")}.\nYour seat: ${p.name}.\n\nSign in with this email address (${p.email}) to take your seat: ${link(id)}`);
  const g = load(id); notify(g);
  return g;
}

/* ---------- live updates ---------- */
const streams = new Map(); // game id -> Set of {res, uid}
function broadcast(id, ver) { for (const s of streams.get(id) || []) s.res.write(`data: ${ver}\n\n`); }
const watching = (id, uid) => [...(streams.get(id) || [])].some(s => s.uid === uid);
setInterval(() => { for (const set of streams.values()) for (const s of set) s.res.write(": ping\n\n"); }, 25e3).unref();

/* ---------- rate limits ---------- */
const hits = new Map();
function limit(key, max, ms) { const t = now(), a = (hits.get(key) || []).filter(x => x > t - ms); if (a.length >= max) return false; a.push(t); hits.set(key, a); return true; }
setInterval(() => { const t = now(); for (const [k, a] of hits) if (!a.some(x => x > t - DAY)) hits.delete(k); }, 36e5).unref();

/* ---------- HTTP ---------- */
const PAGE = fs.readFileSync(path.join(ROOT, "index.html"));
const CSP = ["default-src 'self'", "script-src 'self' 'unsafe-inline' https://accounts.google.com/gsi/client", "style-src 'self' 'unsafe-inline' https://fonts.googleapis.com https://accounts.google.com/gsi/style",
  "font-src https://fonts.gstatic.com", "img-src 'self' data: https://commons.wikimedia.org https://upload.wikimedia.org https://*.googleusercontent.com", "connect-src 'self' https://accounts.google.com/gsi/",
  "frame-src https://accounts.google.com/gsi/", "base-uri 'none'", "form-action 'self'", "frame-ancestors 'none'"].join("; ");
function send(res, status, obj) { const b = JSON.stringify(obj); res.writeHead(status, { "content-type": "application/json; charset=utf-8", "cache-control": "no-store" }); res.end(b); }
function readBody(req) {
  return new Promise((ok, no) => { let n = 0; const parts = [];
    req.on("data", c => { n += c.length; if (n > 65536) { no(new HttpError(413, "That request is too large.")); req.destroy(); } else parts.push(c); });
    req.on("end", () => { try { ok(parts.length ? JSON.parse(Buffer.concat(parts)) : {}); } catch { no(new HttpError(400, "That request was not valid JSON.")); } }); req.on("error", no); });
}
const ip = req => String(req.headers["x-forwarded-for"] || req.socket.remoteAddress || "").split(",")[0].trim();

async function route(req, res) {
  const url = new URL(req.url, "http://x"), p = url.pathname, m = req.method;
  res.setHeader("x-content-type-options", "nosniff"); res.setHeader("referrer-policy", "same-origin");
  if (!p.startsWith("/api/")) {
    if (m !== "GET" && m !== "HEAD") bad(405, "Not allowed.");
    if (p === "/" || p === "/index.html") { res.writeHead(200, { "content-type": "text/html; charset=utf-8", "cache-control": "no-cache", "content-security-policy": CSP }); return res.end(m === "HEAD" ? undefined : PAGE); }
    if (p === "/favicon.ico") { res.writeHead(204); return res.end(); }
    if (p === "/healthz") { res.writeHead(200, { "content-type": "text/plain" }); return res.end("ok"); }
    res.writeHead(404, { "content-type": "text/plain" }); return res.end("Not found");
  }
  let body = {};
  if (m === "POST") {
    if (req.headers["x-cos"] !== "1" || !String(req.headers["content-type"] || "").startsWith("application/json")) bad(403, "Refused.");
    const origin = req.headers.origin; if (origin && origin !== CFG.url) bad(403, "Refused.");
    body = await readBody(req);
  } else if (m !== "GET") bad(405, "Not allowed.");
  const user = sessionUser(req);
  const needUser = () => user || bad(401, "Sign in first.");

  if (m === "GET" && p === "/api/config") return send(res, 200, { google: CFG.google || null, email: true });
  if (m === "GET" && p === "/api/me") return send(res, 200, { user: user ? pubUser(user) : null });
  if (m === "POST" && p === "/api/me") { needUser(); const name = body.name !== undefined ? cleanName(body.name) || user.name : user.name; const nt = body.notify !== undefined ? (body.notify ? 1 : 0) : user.notify;
    Q.setUser.run(name, nt, user.id); return send(res, 200, { user: pubUser(Q.userById.get(user.id)) }); }

  if (m === "POST" && p === "/api/auth/email") {
    const email = normEmail(body.email); if (!EMAIL.test(email)) bad(400, "That email address does not look right.");
    if (!limit("ip:" + ip(req), 20, 36e5) || Q.mailSince.get(email, "login", now() - 36e5).n >= 5) bad(429, "Too many sign-in emails. Wait an hour and try again.");
    const t = token(), next = /^#game-[a-z0-9]{6,20}$/.test(body.next || "") ? body.next : null;
    Q.addLogin.run(sha(t), email, next, now() + 15 * 6e4);
    try { await sendMail(email, "login", "Your Communion of Saints sign-in link", `Open this link within 15 minutes to sign in to Communion of Saints:\n\n${CFG.url}/#signin-${t}\n\nIf you did not ask for it, ignore this email.`); }
    catch (e) { console.error("login mail failed:", e.message); bad(502, "The sign-in email could not be sent. Try Google sign-in, or try again later."); }
    return send(res, 200, { ok: true });
  }
  if (m === "POST" && p === "/api/auth/email/verify") {
    const h = sha(String(body.token || "")), l = Q.login.get(h);
    if (!l || l.used || l.expires < now() || !Q.useLogin.run(h).changes) bad(401, "That sign-in link has expired or was already used. Ask for a new one.");
    const u = userFor(l.email); startSession(res, u); claimSeats(u); return send(res, 200, { user: pubUser(u), next: l.next });
  }
  if (m === "POST" && p === "/api/auth/google") {
    if (!CFG.google) bad(404, "Google sign-in is not switched on.");
    if (!limit("g:" + ip(req), 30, 36e5)) bad(429, "Too many attempts. Wait a while and try again.");
    const g = await verifyGoogle(body.credential); const u = userFor(g.email, g.name); startSession(res, u); claimSeats(u); return send(res, 200, { user: pubUser(u) });
  }
  if (m === "POST" && p === "/api/auth/logout") { if (user) Q.dropSession.run(user.sessionHash); res.setHeader("Set-Cookie", "cos_s=; Path=/; Max-Age=0; HttpOnly; SameSite=Lax"); return send(res, 200, { ok: true }); }

  if (p === "/api/games" && m === "GET") {
    needUser(); claimSeats(user);
    const list = Q.myGames.all(user.id).map(r => { const g = { ...r, st: JSON.parse(r.state) }; const s = statusFor(g, r.seat);
      return { id: r.id, players: g.st.players.map(x => x.name), round: g.st.round, status: s.text, mine: s.mine, over: !!s.over, updated: r.updated }; });
    return send(res, 200, { games: list });
  }
  if (p === "/api/games" && m === "POST") { needUser(); const g = createGame(user, body); return send(res, 200, { id: g.id, view: viewFor(g, 0) }); }

  const gm = /^\/api\/games\/([a-z0-9]{6,20})(\/(act|join|events))?$/.exec(p); if (!gm) bad(404, "Not found.");
  needUser(); claimSeats(user);
  const g = load(gm[1]), seat = g.seats.find(s => s.user_id === user.id), pi = seat ? seat.seat : -1;
  const sub = gm[3];
  if (!sub && m === "GET") {
    if (pi >= 0) return send(res, 200, viewFor(g, pi));
    const open = g.seats.filter(s => s.kind === "human" && !s.email && !s.user_id).map(s => ({ seat: s.seat, name: g.st.players[s.seat].name, cols: g.st.players[s.seat].cols }));
    const invited = g.seats.some(s => s.email && !s.user_id);
    return send(res, 200, { join: true, id: g.id, players: g.st.players.map(x => x.name), open, invited, over: alive(g.st).length <= 1 });
  }
  if (sub === "join" && m === "POST") {
    if (pi >= 0) bad(409, "You already have a seat in this game.");
    if (!Q.takeSeat.run(user.id, g.id, +body.seat).changes) bad(409, "That seat has been taken.");
    const g2 = load(g.id); save(g2); return send(res, 200, viewFor(g2, +body.seat));
  }
  if (pi < 0) bad(403, "You do not have a seat in this game.");
  if (sub === "events" && m === "GET") {
    res.writeHead(200, { "content-type": "text/event-stream", "cache-control": "no-store", connection: "keep-alive", "x-accel-buffering": "no" });
    res.write(`retry: 4000\ndata: ${g.ver}\n\n`);
    const entry = { res, uid: user.id }; if (!streams.has(g.id)) streams.set(g.id, new Set()); streams.get(g.id).add(entry);
    req.on("close", () => { const s = streams.get(g.id); if (s) { s.delete(entry); if (!s.size) streams.delete(g.id); } });
    return;
  }
  if (sub === "act" && m === "POST") {
    if (!limit("act:" + user.id, +env.ACT_RATE || 40, 1e4)) bad(429, "Slow down a little.");
    const a = { a: String(body.a || ""), id: body.id, z: body.z, b: body.b, d: body.d, p: body.p, n: body.n, m: body.m, di: body.di, ids: body.ids, blocks: body.blocks };
    if (a.p !== undefined) a.p = Number.isInteger(+a.p) ? +a.p : undefined;
    const r = withGame(g.st, c => c.doAct(pi, a));
    if (r.err) bad(400, r.err);
    save(g);
    return send(res, 200, { view: viewFor(g, pi), lines: r.lines ? JSON.parse(JSON.stringify(r.lines)) : null, peek: r.peek ? JSON.parse(JSON.stringify(r.peek)) : null });
  }
  bad(404, "Not found.");
}

const server = http.createServer((req, res) => {
  route(req, res).catch(e => {
    if (!(e instanceof HttpError)) console.error(e);
    if (res.headersSent) return res.end();
    send(res, e.status || 500, { err: e instanceof HttpError ? e.message : "Something went wrong on the server." });
  });
});
server.listen(CFG.port, () => console.log(`Communion of Saints on :${CFG.port} (${CFG.url}); google ${CFG.google ? "on" : "off"}, mail ${CFG.sesKey ? "SES" : "log only"}`));

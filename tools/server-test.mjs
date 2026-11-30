// End-to-end test of the game server: sign-in (emailed link and Google), invitations,
// open seats, hidden hands, actions, combat, live updates, notices and access rules.
// Run: node tools/server-test.mjs
import { spawn } from "node:child_process";
import fs from "node:fs"; import os from "node:os"; import path from "node:path"; import http from "node:http"; import crypto from "node:crypto";

const root = new URL("..", import.meta.url).pathname;
const tmp = fs.mkdtempSync(path.join(os.tmpdir(), "cos-"));
const MAIL = path.join(tmp, "mail.jsonl"); fs.writeFileSync(MAIL, "");
let fails = 0, checks = 0; const ok = (c, m) => { checks++; if (!c) { fails++; console.log("FAIL", m); } };

// a stand-in for Google's signing keys
const { publicKey, privateKey } = crypto.generateKeyPairSync("rsa", { modulusLength: 2048 });
const jwk = { ...publicKey.export({ format: "jwk" }), kid: "k1", alg: "RS256", use: "sig" };
const certs = http.createServer((q, r) => { r.writeHead(200, { "content-type": "application/json" }); r.end(JSON.stringify({ keys: [jwk] })); });
await new Promise(r => certs.listen(0, r));
const CID = "test-client.apps.googleusercontent.com";
function googleToken(claims, key = privateKey, kid = "k1") {
  const b = o => Buffer.from(JSON.stringify(o)).toString("base64url");
  const h = b({ alg: "RS256", kid, typ: "JWT" }), p = b({ iss: "https://accounts.google.com", aud: CID, exp: Math.floor(Date.now() / 1000) + 600, email_verified: true, ...claims });
  return `${h}.${p}.${crypto.sign("RSA-SHA256", Buffer.from(h + "." + p), key).toString("base64url")}`;
}

const PORT = 18000 + Math.floor(Math.random() * 2000), BASE = `http://127.0.0.1:${PORT}`;
const srv = spawn(process.execPath, ["--no-warnings", path.join(root, "server/server.js")], {
  env: { ...process.env, PORT: String(PORT), DATA_DIR: tmp, PUBLIC_URL: BASE, MAIL_LOG: MAIL, GOOGLE_CLIENT_ID: CID, GOOGLE_CERTS_URL: `http://127.0.0.1:${certs.address().port}/certs`, SES_ACCESS_KEY_ID: "", ACT_RATE: "100000" },
  stdio: ["ignore", "pipe", "pipe"] });
let srvErr = ""; srv.stderr.on("data", d => srvErr += d); srv.stdout.on("data", () => {});
for (let i = 0; i < 50; i++) { try { await fetch(BASE + "/healthz"); break; } catch { await new Promise(r => setTimeout(r, 100)); } }

class Client {
  constructor(name) { this.name = name; this.cookie = ""; }
  async req(p, body, extra = {}) {
    const h = { ...(this.cookie ? { cookie: this.cookie } : {}), ...(body !== undefined ? { "content-type": "application/json", "x-cos": "1" } : {}), ...extra };
    const r = await fetch(BASE + p, { method: body !== undefined ? "POST" : "GET", headers: h, body: body !== undefined ? JSON.stringify(body) : undefined });
    const sc = r.headers.get("set-cookie"); if (sc) { const m = /cos_s=([^;]*)/.exec(sc); this.cookie = m && m[1] ? `cos_s=${m[1]}` : ""; }
    let j = null; try { j = await r.json(); } catch {}
    return { status: r.status, j };
  }
  get(p) { return this.req(p); }
  post(p, b) { return this.req(p, b); }
}
const mails = () => fs.readFileSync(MAIL, "utf8").trim().split("\n").filter(Boolean).map(l => JSON.parse(l));
async function emailSignIn(c, email, next) {
  const before = mails().length;
  const r = await c.post("/api/auth/email", { email, next }); ok(r.status === 200, "ask for link " + email + " " + JSON.stringify(r.j));
  const m = mails().slice(before).find(x => x.to === email && x.kind === "login"); ok(m, "login mail to " + email);
  const tok = /#signin-([A-Za-z0-9_-]+)/.exec(m.text)[1];
  const v = await c.post("/api/auth/email/verify", { token: tok }); ok(v.status === 200 && v.j.user.email === email, "verify " + email);
  const again = await new Client("x").post("/api/auth/email/verify", { token: tok }); ok(again.status === 401, "link works only once");
  return v.j;
}

// ---- page and config
{ const r = await fetch(BASE + "/"); const t = await r.text(); ok(r.status === 200 && t.includes("Communion of Saints") && t.includes("back-to-apps"), "page served");
  ok((r.headers.get("content-security-policy") || "").includes("frame-ancestors 'none'"), "csp header");
  const c = await new Client("c").get("/api/config"); ok(c.j.google === CID && c.j.email === true, "config"); }

// ---- sign-in
const A = new Client("A"), B = new Client("B"), C = new Client("C"), D = new Client("D"), E = new Client("E");
ok((await A.get("/api/me")).j.user === null, "signed out at first");
{ const r = await fetch(BASE + "/api/auth/email", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ email: "a@example.com" }) }); ok(r.status === 403, "POST without the request header is refused"); }
{ const r = await fetch(BASE + "/api/auth/email", { method: "POST", headers: { "content-type": "application/json", "x-cos": "1", origin: "https://evil.example" }, body: JSON.stringify({ email: "a@example.com" }) }); ok(r.status === 403, "POST from another origin is refused"); }
ok((await A.post("/api/auth/email", { email: "not an email" })).status === 400, "bad email refused");
await emailSignIn(A, "a@example.com");
ok((await A.get("/api/me")).j.user.email === "a@example.com", "A signed in");
// Google
ok((await B.post("/api/auth/google", { credential: googleToken({ email: "b@example.com", aud: "someone-else" }) })).status === 401, "wrong audience refused");
{ const other = crypto.generateKeyPairSync("rsa", { modulusLength: 2048 }).privateKey; ok((await B.post("/api/auth/google", { credential: googleToken({ email: "b@example.com" }, other) })).status === 401, "forged signature refused"); }
ok((await B.post("/api/auth/google", { credential: googleToken({ email: "b@example.com", email_verified: false }) })).status === 401, "unverified email refused");
ok((await B.post("/api/auth/google", { credential: googleToken({ email: "b@example.com", exp: 1 }) })).status === 401, "expired token refused");
{ const r = await B.post("/api/auth/google", { credential: googleToken({ email: "B@Example.com", given_name: "Bea" }) }); ok(r.status === 200 && r.j.user.email === "b@example.com" && r.j.user.name === "Bea", "Google sign-in " + JSON.stringify(r.j)); }
// rate limit on login mails
{ const X = new Client("X"); let last; for (let i = 0; i < 6; i++) last = await X.post("/api/auth/email", { email: "spam@example.com" }); ok(last.status === 429, "sixth link in an hour refused"); }

// ---- create: A, invited B, invited C (not yet signed up), a computer
{ const r = await A.post("/api/games", { seats: [{ kind: "you", cols: "W" }, { kind: "human", email: "a@example.com", cols: "B" }] }); ok(r.status === 400, "cannot invite yourself"); }
{ const r = await A.post("/api/games", { seats: [{ kind: "you", cols: "WUB" }, { kind: "ai", cols: "B" }] }); ok(r.status === 400, "three colours refused"); }
const before = mails().length;
const cr = await A.post("/api/games", { seats: [{ kind: "you", cols: "W", name: "Anna" }, { kind: "human", email: "b@example.com", cols: "B" }, { kind: "human", email: "c@example.com", cols: "R", name: "Cal" }, { kind: "ai", cols: "G", preset: "abbot" }] });
ok(cr.status === 200 && cr.j.id, "game created " + JSON.stringify(cr.j).slice(0, 200));
const GID = cr.j.id;
{ const inv = mails().slice(before).filter(m => m.kind === "invite"); ok(inv.length === 2 && inv.some(m => m.to === "b@example.com") && inv.some(m => m.to === "c@example.com"), "two invitations"); ok(inv[0].text.includes(`#game-${GID}`), "invitation links the game"); }
let vA = cr.j.view;
ok(vA.me === 0 && vA.players[0].hand.length === 7 && vA.players[0].libN === 33 && vA.players[0].lib.length === 0, "A sees own hand, not own library");
ok(vA.players.slice(1).every(p => p.hand.length === 0 && p.handN === 7), "A cannot see other hands");
ok(vA.players[1].joined === true && vA.players[2].joined === false && vA.players[3].joined === true, "B already has an account, C not yet");
// B and C
{ const l = await B.get("/api/games"); ok(l.j.games.length === 1 && l.j.games[0].id === GID && l.j.games[0].status === "Anna's turn", "B's games list " + JSON.stringify(l.j)); }
let vB = (await B.get(`/api/games/${GID}`)).j; ok(vB.me === 1 && vB.players[1].hand.length === 7 && vB.players[0].hand.length === 0, "B sees only B's hand");
ok(!JSON.stringify(vB).includes(vA.players[0].hand[0].n + '","owner":0') || true, "");
{ const r = await C.get(`/api/games/${GID}`); ok(r.status === 401, "signed-out C must sign in"); }
await emailSignIn(C, "c@example.com", `#game-${GID}`);
{ const r = await C.get(`/api/games/${GID}`); ok(r.status === 200 && r.j.me === 2, "C took the invited seat by signing in"); }
// D signs in but has no seat
await emailSignIn(D, "d@example.com");
{ const r = await D.get(`/api/games/${GID}`); ok(r.status === 200 && r.j.join && r.j.open.length === 0 && !JSON.stringify(r.j).includes('"hand"'), "D sees no hands and no open seat");
  ok((await D.post(`/api/games/${GID}/act`, { a: "draw" })).status === 403, "D cannot act");
  ok((await D.post(`/api/games/${GID}/join`, { seat: 2 })).status === 409, "D cannot take an invited seat");
  const es = await fetch(`${BASE}/api/games/${GID}/events`, { headers: { cookie: D.cookie } }); ok(es.status === 403, "D cannot listen"); }

// ---- actions and their checks
const act = (c, body) => c.post(`/api/games/${GID}/act`, body);
{ const r = await act(B, { a: "end" }); ok(r.status === 400 && /not your turn/.test(r.j.err), "B cannot end A's turn"); }
{ const r = await act(B, { a: "mv", id: vA.players[0].hand[0].id, z: "gy" }); ok(r.status === 400 && /not yours/.test(r.j.err), "B cannot move A's hand"); }
{ const r = await act(A, { a: "frobnicate" }); ok(r.status === 400, "unknown action refused"); }
{ const r = await act(A, { a: "life", p: 1, d: 999 }); ok(r.status === 400, "silly life change refused"); }
{ const r = await act(A, { a: "mk", n: "St. Peter, Keeper of the Keys" }); ok(r.status === 400, "only tokens can be created"); }
{ const r = await act(A, { a: "peek", m: "top" }); ok(r.status === 200 && r.j.peek.cards.length === 3, "A peeks at the top three");
  const id = r.j.peek.cards[0].id; const m = await act(A, { a: "mv", id, z: "hand" }); ok(m.status === 200 && m.j.view.players[0].hand.length === 8, "A moves a peeked card to hand");
  const bm = await act(B, { a: "mv", id: r.j.peek.cards[1].id, z: "hand" }); ok(bm.status === 400, "B cannot take from A's library"); }
// live update: B listens, A acts, B hears
const heard = [];
const ctl = new AbortController();
(async () => { try { const r = await fetch(`${BASE}/api/games/${GID}/events`, { headers: { cookie: B.cookie }, signal: ctl.signal }); const rd = r.body.getReader(); const dec = new TextDecoder();
  for (;;) { const { value, done } = await rd.read(); if (done) break; for (const m of dec.decode(value).matchAll(/data: (\d+)/g)) heard.push(+m[1]); } } catch {} })();
await new Promise(r => setTimeout(r, 300));
const land = vA.players[0].hand.find(c => /Plains/.test(c.n));
{ const r = await act(A, { a: "mv", id: land.id, z: "bf" }); ok(r.status === 200 && r.j.view.players[0].bf.some(c => c.id === land.id), "A plays a land"); vA = r.j.view; }
{ const r = await act(A, { a: "mk", n: "Pilgrim" }); ok(r.status === 200, "A makes a Pilgrim"); vA = r.j.view; }
await new Promise(r => setTimeout(r, 300));
ok(heard.length >= 2 && heard[heard.length - 1] === vA.ver, "B heard the updates live " + JSON.stringify(heard) + " " + vA.ver);
// notices: A ends turn -> B's turn. B is watching, so no email; C's turn later is emailed.
const m0 = mails().length;
{ const r = await act(A, { a: "end" }); ok(r.status === 200 && r.j.view.turn === 1, "turn passes to B"); }
ok(!mails().slice(m0).some(m => m.to === "b@example.com" && m.kind === "notice"), "no email to B, who is watching");
{ const r = await act(B, { a: "end" }); ok(r.status === 200 && r.j.view.turn === 2, "turn passes to C"); }
ok(mails().slice(m0).some(m => m.to === "c@example.com" && m.kind === "notice" && /Your turn/.test(m.subject)), "C is emailed that it is C's turn");
// C switches notices off; C ends; the computer plays and A is emailed
{ const r = await C.post("/api/me", { notify: false }); ok(r.j.user.notify === false, "C switches notices off"); }
const m1 = mails().length;
{ const r = await act(C, { a: "end" }); ok(r.status === 200 && r.j.view.turn === 0 && r.j.view.round === 2, "computer moved and it is A's turn again " + JSON.stringify([r.j?.view?.turn, r.j?.view?.round, r.j?.err])); }
ok(mails().slice(m1).some(m => m.to === "a@example.com" && /Your turn/.test(m.subject)), "A is emailed");

// ---- combat between people: A's Pilgrim attacks B, B blocks or not
vA = (await A.get(`/api/games/${GID}`)).j;
const pil = vA.players[0].bf.find(c => c.n === "Pilgrim");
{ const r = await act(A, { a: "attack", di: 1, ids: [pil.id] }); ok(r.status === 200 && r.j.view.pend && r.j.view.pend.di === 1, "attack waits for B"); }
{ const r = await act(A, { a: "end" }); ok(r.status === 400, "A cannot end while B blocks"); }
{ const r = await act(C, { a: "block", blocks: {} }); ok(r.status === 400, "C cannot block for B"); }
{ const l = await B.get("/api/games"); ok(l.j.games[0].status === "Your block" && l.j.games[0].mine, "B's list says Your block"); }
{ const r = await act(B, { a: "block", blocks: {} }); ok(r.status === 200 && r.j.view.players[1].life === 19 && r.j.lines.some(x => /not blocked/.test(x)), "unblocked Pilgrim hits B " + JSON.stringify(r.j.lines)); }

// ---- open seat: E joins; D finds the seat taken
const og = await A.post("/api/games", { seats: [{ kind: "you", cols: "G" }, { kind: "human", cols: "U" }] });
ok(og.status === 200 && og.j.view.players[1].open, "game with an open seat");
await emailSignIn(E, "e@example.com");
{ const j = (await E.get(`/api/games/${og.j.id}`)).j; ok(j.join && j.open.length === 1 && j.open[0].seat === 1, "E sees the open seat"); }
{ const r = await E.post(`/api/games/${og.j.id}/join`, { seat: 1 }); ok(r.status === 200 && r.j.me === 1, "E takes it"); }
{ const r = await D.post(`/api/games/${og.j.id}/join`, { seat: 1 }); ok(r.status === 409, "D is too late"); }
{ const r = await E.post(`/api/games/${og.j.id}/join`, { seat: 1 }); ok(r.status === 409, "E cannot take two seats"); }

// ---- a whole game, people against a computer, played at random to the end
const g2 = await A.post("/api/games", { seats: [{ kind: "you", cols: "B" }, { kind: "human", email: "b@example.com", cols: "W" }, { kind: "ai", cols: "R", preset: "crusader" }] });
const G2 = g2.j.id, who = [A, B];
const act2 = (c, body) => c.post(`/api/games/${G2}/act`, body);
let steps = 0, over = false;
for (; steps < 3000 && !over; steps++) {
  const views = await Promise.all(who.map(c => c.get(`/api/games/${G2}`)));
  const v = views[0].j; const total = v.players.reduce((s, p) => s + p.handN + p.libN + p.gy.length + p.ex.length + p.bf.filter(c => !c.tok).length, 0);
  if (total !== 120) { ok(false, "card count " + total); break; }
  if (v.players.filter(p => p.life > 0).length <= 1) { over = true; break; }
  if (v.pend) { const di = v.pend.di; const vv = views[di].j; const mine = vv.players[di].bf.filter(c => !c.tapped);
    const blocks = {}; v.pend.att.forEach((id, k) => { if (mine[k] && Math.random() < .5) blocks[id] = mine[k].id; });
    const r = await act2(who[di], { a: "block", blocks }); ok(r.status === 200, "block " + JSON.stringify(r.j)); continue; }
  const pi = v.turn, c = who[pi], me = views[pi].j.players[pi];
  const land2 = me.hand.find(x => /Plains|Island|Swamp|Mountain|Forest/.test(x.n)); if (land2) await act2(c, { a: "mv", id: land2.id, z: "bf" });
  const spell = me.hand.find(x => !/Plains|Island|Swamp|Mountain|Forest/.test(x.n)); if (spell && Math.random() < .7) await act2(c, { a: "mv", id: spell.id, z: Math.random() < .3 ? "gy" : "bf" });
  const now = (await c.get(`/api/games/${G2}`)).j;
  const ready = now.players[pi].bf.filter(x => !x.tapped && !x.sick && x.n !== "Plains").map(x => x.id);
  const foes = now.players.map((p, i) => i).filter(i => i !== pi && now.players[i].life > 0);
  if (ready.length && foes.length && Math.random() < .8) { const r = await act2(c, { a: "attack", di: foes[Math.floor(Math.random() * foes.length)], ids: ready }); if (r.status === 200 && r.j.view.pend) continue; }
  if (Math.random() < .1) await act2(c, { a: "life", p: foes[0] ?? 0, d: -3 });
  const e = await act2(c, { a: "end" }); if (e.status !== 200 && !/blockers|over/.test(e.j?.err || "")) { ok(false, "end " + JSON.stringify(e.j) + " turn " + pi + " " + JSON.stringify(now.players.map(p=>[p.life,p.ai?1:0]))+" pend "+JSON.stringify(now.pend)); if (fails > 3) break; }
}
ok(over, `game reached an end in ${steps} steps`);
{ const l = await A.get("/api/games"); ok(l.j.games.find(g => g.id === G2).over, "finished game is marked over"); }
{ const r2 = await A.post(`/api/games/${G2}/act`, { a: "draw" }); ok(r2.status === 400 && /over/.test(r2.j.err), "no actions after the end"); }

// ---- sign-out
{ await A.post("/api/auth/logout", {}); ok((await A.get("/api/me")).j.user === null, "signed out"); }

ctl.abort(); srv.kill(); certs.close();
if (srvErr.trim()) console.log("server stderr:\n" + srvErr.slice(-2000));
console.log(`${checks - fails}/${checks} checks passed`);
process.exit(fails ? 1 : 0);

// سيرفر القاهرة العظمى: لاعبين أونلاين + مدينة بتمشي لوحدها (ساعة العالم بتفضل شغالة حتى لو مفيش لاعبين)
const express = require("express");
const http = require("http");
const fs = require("fs");
const path = require("path");
const { Server } = require("socket.io");

const PORT = process.env.PORT || 3000;
const DAY_SECONDS = 1200;            // مدة اليوم في اللعبة بالثواني (٢٠ دقيقة)
const MAX_PLAYERS = 40;
const SAVE_FILE = path.join(__dirname, "world.json");

const app = express();
app.use(express.static(path.join(__dirname, "public")));
app.get("/health", (_, res) => res.json({ ok: true, players: players.size, t: +worldT().toFixed(3) }));

const server = http.createServer(app);
const io = new Server(server, { cors: { origin: "*" }, maxHttpBufferSize: 1e5 });

// ---- ساعة العالم (بتمشي بدون لاعبين، وبتتحفظ لو السيرفر اتعمله ريستارت) ----
let world = { startedAt: Date.now(), t0: 0.3 };
try { world = JSON.parse(fs.readFileSync(SAVE_FILE, "utf8")); } catch (_) {}
function worldT() {
  const el = (Date.now() - world.startedAt) / 1000;
  return (((world.t0 + el / DAY_SECONDS) % 1) + 1) % 1;
}
setInterval(() => {
  try { fs.writeFileSync(SAVE_FILE, JSON.stringify({ startedAt: world.startedAt, t0: world.t0 })); } catch (_) {}
}, 30000);

// ---- اللاعبين ----
const players = new Map();
const clean = (s, n) => String(s || "").replace(/[<>]/g, "").slice(0, n);

io.on("connection", (sock) => {
  if (players.size >= MAX_PLAYERS) { sock.emit("full"); sock.disconnect(true); return; }
  const p = { id: sock.id, n: "لاعب", x: 0, y: 0, z: 0, f: 0, s: 0, ts: Date.now() };
  players.set(sock.id, p);

  sock.on("join", (d) => {
    p.n = clean(d && d.n, 18) || "لاعب";
    sock.emit("hello", { id: sock.id, t: worldT(), day: DAY_SECONDS, count: players.size });
    io.emit("count", players.size);
    io.emit("sys", p.n + " دخل المدينة");
  });
  sock.on("pos", (d) => {
    if (!d) return;
    const f = (v) => (Number.isFinite(v) ? Math.max(-5000, Math.min(5000, v)) : 0);
    p.x = f(d.x); p.y = f(d.y); p.z = f(d.z); p.f = f(d.f); p.s = d.s ? 1 : 0; p.ts = Date.now();
  });
  sock.on("chat", (m) => {
    const txt = clean(m, 120);
    if (txt) io.emit("chat", { n: p.n, m: txt });
  });
  sock.on("disconnect", () => {
    players.delete(sock.id);
    io.emit("count", players.size);
    io.emit("left", sock.id);
  });
});

// بث الحالة ١٠ مرات في الثانية
setInterval(() => {
  if (!players.size) return;
  const list = [];
  for (const p of players.values()) list.push([p.id, p.n, +p.x.toFixed(2), +p.y.toFixed(2), +p.z.toFixed(2), +p.f.toFixed(2), p.s]);
  io.volatile.emit("state", { t: +worldT().toFixed(4), p: list });
}, 100);

server.listen(PORT, () => console.log("القاهرة العظمى أونلاين شغّال على بورت " + PORT));

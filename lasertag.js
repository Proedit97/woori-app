// 우리기록 · 레이저 태그 (휴대폰 카메라로 상대를 조준해 쏘는 2인 실시간 대결)
// 사람 인식: MediaPipe Pose (Apache-2.0, mp/ 폴더에 함께 배포)
// window.WooriLaser.open({ mode:"duel"|"practice", game, me, names, data:{hits(),readies()}, sendHit(dmg,head), sendReady(), finish(result), onClose(fromPop), onRematch })
(function () {
  "use strict";
  const DUR = 180000, PRACTICE = 60000, HP = 100, BODY = 12, HEAD = 25, INVULN = 900, AMMO = 8, RELOAD = 1800, FIRE_GAP = 380, COUNT = 4000;
  let root, opts = {}, video, cv, ctx, stream = null, pose = null, poseReady = false, raf = 0, busy = false, lastSend = 0;
  let lm = null, lmAt = 0, ammo = AMMO, reloading = 0, lastFire = 0, shots = 0, hitsMine = 0, heads = 0, practiceScore = 0;
  let phase = "init", startAt = 0, endShown = false, seenHits = new Set(), fx = [], flashT = 0, audio = null, myReady = false;
  const $ = s => root.querySelector(s);
  const esc = s => String(s ?? "").replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
  const nm = id => (opts.names && opts.names[id]) || "상대";
  const other = () => (opts.game && opts.game.players || []).find(p => p !== opts.me);

  // ---------- 체력 계산 (두 기기가 같은 기록으로 같은 결과를 내도록) ----------
  function compute() {
    const g = opts.game, hp = {}, hitsBy = {};
    if (!g) return { hp, ko: null };
    g.players.forEach(p => { hp[p] = HP; hitsBy[p] = 0; });
    const end = startAt + DUR, lastHitOn = {};
    const list = (opts.data.hits() || []).filter(h => h.at >= startAt && h.at <= end).sort((a, b) => a.at - b.at || (a.id < b.id ? -1 : 1));
    let ko = null;
    for (const h of list) {
      const target = g.players.find(p => p !== h.by); if (!target) continue;
      if (lastHitOn[target] && h.at - lastHitOn[target] < INVULN) continue; // 맞은 직후 잠깐 무적
      lastHitOn[target] = h.at; hp[target] = Math.max(0, hp[target] - h.dmg); hitsBy[h.by]++;
      if (hp[target] <= 0) { ko = { winner: h.by, at: h.at }; break; }
    }
    return { hp, ko, hitsBy };
  }
  function readyStart() {
    const g = opts.game, rs = opts.data.readies() || [];
    const by = {}; rs.forEach(r => { if (!by[r.by] || r.at > by[r.by]) by[r.by] = r.at; });
    if (!g.players.every(p => by[p])) return 0;
    return Math.max(...g.players.map(p => by[p])) + COUNT;
  }

  // ---------- 명중 판정 ----------
  function target() {
    if (!lm || performance.now() - lmAt > 600 || !video.videoWidth) return null;
    const W = video.videoWidth, H = video.videoHeight;
    const P = lm.map(p => ({ x: p.x * W, y: p.y * H, v: p.visibility == null ? 1 : p.visibility }));
    const vis = P.filter(p => p.v > 0.5);
    if (vis.length < 5) return null;
    const pick = ids => ids.map(i => P[i]).filter(p => p && p.v > 0.5);
    const headPts = pick([0, 2, 5, 7, 8]), sh = pick([11, 12]);
    const shW = sh.length === 2 ? Math.hypot(sh[0].x - sh[1].x, sh[0].y - sh[1].y) : 0;
    let head = null;
    if (headPts.length) {
      const cx = headPts.reduce((s, p) => s + p.x, 0) / headPts.length, cy = headPts.reduce((s, p) => s + p.y, 0) / headPts.length;
      const ears = pick([7, 8]); const earW = ears.length === 2 ? Math.hypot(ears[0].x - ears[1].x, ears[0].y - ears[1].y) : 0;
      head = { x: cx, y: cy, r: Math.max(earW * 0.7, shW * 0.32, Math.min(W, H) * 0.035) };
    }
    let x0 = Math.min(...vis.map(p => p.x)), x1 = Math.max(...vis.map(p => p.x)), y0 = Math.min(...vis.map(p => p.y)), y1 = Math.max(...vis.map(p => p.y));
    const padX = Math.max((x1 - x0) * 0.18, shW * 0.25, W * 0.02);
    x0 -= padX; x1 += padX; y1 += (y1 - y0) * 0.04;
    if (head) y0 = Math.min(y0, head.y - head.r);
    return { W, H, head, box: { x0, y0, x1, y1 } };
  }
  function aimResult(t) {
    if (!t) return null;
    const cx = t.W / 2, cy = t.H / 2;
    if (t.head && Math.hypot(cx - t.head.x, cy - t.head.y) <= t.head.r) return "head";
    const b = t.box; if (cx >= b.x0 && cx <= b.x1 && cy >= b.y0 && cy <= b.y1) return "body";
    return null;
  }

  // ---------- 소리 ----------
  function beep(kind) {
    try {
      audio = audio || new (window.AudioContext || window.webkitAudioContext)();
      const o = audio.createOscillator(), g = audio.createGain(), t = audio.currentTime;
      o.connect(g); g.connect(audio.destination);
      if (kind === "fire") { o.type = "square"; o.frequency.setValueAtTime(1400, t); o.frequency.exponentialRampToValueAtTime(220, t + .14); g.gain.setValueAtTime(.12, t); g.gain.exponentialRampToValueAtTime(.001, t + .15); o.start(t); o.stop(t + .16); }
      else if (kind === "hit") { o.type = "triangle"; o.frequency.setValueAtTime(880, t); o.frequency.setValueAtTime(1320, t + .06); g.gain.setValueAtTime(.18, t); g.gain.exponentialRampToValueAtTime(.001, t + .2); o.start(t); o.stop(t + .21); }
      else if (kind === "hurt") { o.type = "sawtooth"; o.frequency.setValueAtTime(160, t); o.frequency.exponentialRampToValueAtTime(60, t + .3); g.gain.setValueAtTime(.2, t); g.gain.exponentialRampToValueAtTime(.001, t + .32); o.start(t); o.stop(t + .33); }
      else if (kind === "tick") { o.type = "sine"; o.frequency.setValueAtTime(660, t); g.gain.setValueAtTime(.12, t); g.gain.exponentialRampToValueAtTime(.001, t + .12); o.start(t); o.stop(t + .13); }
      else if (kind === "empty") { o.type = "square"; o.frequency.setValueAtTime(120, t); g.gain.setValueAtTime(.06, t); g.gain.exponentialRampToValueAtTime(.001, t + .05); o.start(t); o.stop(t + .06); }
    } catch { }
  }
  const vib = p => { try { navigator.vibrate && navigator.vibrate(p); } catch { } };

  // ---------- 화면 ----------
  function css() {
    if (document.getElementById("laser-css")) return;
    const st = document.createElement("style"); st.id = "laser-css";
    st.textContent = `
#laser{position:fixed;inset:0;z-index:70;background:#05070d;color:#fff;font-family:Inter,"Noto Sans KR",sans-serif;user-select:none;-webkit-user-select:none;overflow:hidden;touch-action:manipulation}
#laser video{position:absolute;inset:0;width:100%;height:100%;object-fit:cover}
#laser canvas{position:absolute;inset:0;width:100%;height:100%;pointer-events:none}
#laser .lz-top{position:absolute;left:0;right:0;top:0;padding:calc(env(safe-area-inset-top) + 10px) 12px 8px;display:flex;gap:10px;align-items:center;background:linear-gradient(#000a,transparent)}
#laser .lz-x{width:38px;height:38px;border-radius:12px;background:#ffffff26;border:0;color:#fff;font-size:16px;flex:none}
#laser .lz-hp{flex:1;min-width:0}#laser .lz-hp small{font-size:11px;font-weight:700;opacity:.9;display:flex;justify-content:space-between}
#laser .lz-bar{height:9px;border-radius:5px;background:#ffffff2a;overflow:hidden;margin-top:3px}#laser .lz-bar i{display:block;height:100%;border-radius:5px;transition:width .25s}
#laser .lz-me i{background:linear-gradient(90deg,#51cf66,#94d82d)}#laser .lz-op i{background:linear-gradient(90deg,#ff6b6b,#ff922b);margin-left:auto}
#laser .lz-time{font:800 18px Inter,sans-serif;min-width:52px;text-align:center;flex:none}
#laser .lz-bot{position:absolute;left:0;right:0;bottom:0;padding:10px 16px calc(env(safe-area-inset-bottom) + 18px);display:flex;align-items:flex-end;gap:12px;background:linear-gradient(transparent,#000b)}
#laser .lz-ammo{display:flex;gap:4px;flex-wrap:wrap;width:110px}#laser .lz-ammo i{width:9px;height:20px;border-radius:3px;background:#4dd4f0;box-shadow:0 0 8px #4dd4f0aa}#laser .lz-ammo i.off{background:#ffffff26;box-shadow:none}
#laser .lz-rl{margin-top:8px;border:0;border-radius:12px;background:#ffffff26;color:#fff;font-weight:800;font-size:13px;padding:9px 12px}
#laser .lz-mid{flex:1;text-align:center;font-weight:800;font-size:14px;text-shadow:0 1px 4px #000;padding-bottom:20px}
#laser .lz-fire{width:96px;height:96px;border-radius:50%;border:4px solid #ffffffcc;background:radial-gradient(circle at 40% 35%,#ff8787,#e03131 60%,#a51111);color:#fff;font:900 18px Inter,sans-serif;box-shadow:0 0 24px #ff6b6b88;flex:none}
#laser .lz-fire:active{transform:scale(.94)}
#laser .lz-ov{position:absolute;inset:0;display:flex;align-items:center;justify-content:center;background:#000b;z-index:5;padding:24px}
#laser .lz-card{background:#11151f;border:1px solid #ffffff22;border-radius:24px;padding:24px 20px;width:min(340px,92%);text-align:center}
#laser .lz-card h2{margin:6px 0}#laser .lz-card p{opacity:.8;font-size:14px;line-height:1.55}
#laser .lz-card button{display:block;width:100%;border:0;border-radius:14px;padding:14px;font-weight:800;font-size:15px;margin-top:10px;background:#4dd4f0;color:#05070d}
#laser .lz-card button.sub{background:#ffffff1a;color:#fff}
#laser .lz-count{font:900 110px Inter,sans-serif;text-shadow:0 0 30px #4dd4f0}
#laser .lz-flash{position:absolute;inset:0;pointer-events:none;box-shadow:inset 0 0 120px 40px #ff000000;transition:box-shadow .35s}
#laser .lz-flash.on{box-shadow:inset 0 0 140px 60px #ff2020cc;transition:none}
#laser .lz-safe{font-size:12px;opacity:.7;margin-top:10px}`;
    document.head.appendChild(st);
  }
  function build() {
    css();
    root = document.createElement("div"); root.id = "laser";
    root.innerHTML = `<video playsinline muted autoplay></video><canvas></canvas><div class="lz-flash"></div>
      <div class="lz-top"><button class="lz-x" aria-label="닫기">✕</button>
        <div class="lz-hp lz-me"><small><span id="lzMeN">나</span><span id="lzMeV">100</span></small><div class="lz-bar"><i id="lzMeB" style="width:100%"></i></div></div>
        <div class="lz-time" id="lzTime">3:00</div>
        <div class="lz-hp lz-op"><small><span id="lzOpV">100</span><span id="lzOpN">상대</span></small><div class="lz-bar"><i id="lzOpB" style="width:100%"></i></div></div></div>
      <div class="lz-bot"><div><div class="lz-ammo" id="lzAmmo"></div><button class="lz-rl" id="lzRl">재장전</button></div><div class="lz-mid" id="lzMid"></div><button class="lz-fire" id="lzFire" aria-label="발사">FIRE</button></div>
      <div class="lz-ov" id="lzOv"></div>`;
    document.body.appendChild(root);
    video = root.querySelector("video"); cv = root.querySelector("canvas"); ctx = cv.getContext("2d");
    $(".lz-x").onclick = () => api.close();
    $("#lzFire").addEventListener("pointerdown", e => { e.preventDefault(); fire(); });
    $("#lzRl").onclick = () => reload();
    window.addEventListener("resize", resize);
  }
  function resize() { if (!root) return; const d = Math.min(2, window.devicePixelRatio || 1); cv.width = root.clientWidth * d; cv.height = root.clientHeight * d; }
  function overlay(html) { const o = $("#lzOv"); if (!html) { o.style.display = "none"; o.innerHTML = ""; return; } o.style.display = "flex"; o.innerHTML = html; }

  async function startCamera() {
    if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) throw new Error("이 브라우저는 카메라를 지원하지 않아요");
    stream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: { ideal: "environment" }, width: { ideal: 1280 }, height: { ideal: 720 } }, audio: false });
    video.srcObject = stream; await video.play().catch(() => { });
  }
  function loadScript(src) { return new Promise((ok, no) => { if (window.Pose) return ok(); const s = document.createElement("script"); s.src = src; s.onload = ok; s.onerror = () => no(new Error("인식 엔진을 불러오지 못했어요")); document.head.appendChild(s); }); }
  async function startPose() {
    if (pose && poseReady) return;
    await loadScript("mp/pose.js");
    pose = new window.Pose({ locateFile: f => "mp/" + f });
    pose.setOptions({ modelComplexity: 0, smoothLandmarks: true, enableSegmentation: false, minDetectionConfidence: 0.5, minTrackingConfidence: 0.5, selfieMode: false });
    pose.onResults(r => { lm = r.poseLandmarks || null; lmAt = performance.now(); });
    await pose.initialize(); poseReady = true;
  }
  function stopCamera() { if (stream) stream.getTracks().forEach(t => t.stop()); stream = null; if (video) video.srcObject = null; }

  async function boot() {
    phase = "init"; myReady = false; endShown = false; seenHits = new Set((opts.mode === "duel" ? opts.data.hits() : []).map(h => h.id));
    ammo = AMMO; reloading = 0; shots = 0; hitsMine = 0; heads = 0; practiceScore = 0; fx = []; startAt = 0; lm = null;
    $("#lzMeN").textContent = nm(opts.me) + " (나)"; $("#lzOpN").textContent = opts.mode === "duel" ? nm(other()) : "연습";
    $(".lz-op").style.visibility = opts.mode === "duel" ? "" : "hidden";
    overlay(`<div class="lz-card"><div style="font-size:42px">🔫</div><h2>준비 중…</h2><p id="lzBoot">카메라를 켜고 사람 인식 엔진을 불러오고 있어요.<br>처음 한 번은 약 10MB를 내려받아요.</p></div>`);
    try { await startCamera(); } catch (e) {
      overlay(`<div class="lz-card"><div style="font-size:42px">📷</div><h2>카메라를 쓸 수 없어요</h2><p>${esc(e.name === "NotAllowedError" ? "카메라 권한이 꺼져 있어요. 휴대폰 설정에서 이 앱(또는 브라우저)의 카메라 권한을 허용한 뒤 다시 열어주세요." : e.message || "카메라를 켜지 못했어요")}</p><button class="sub" data-close>닫기</button></div>`);
      root.querySelector("[data-close]").onclick = () => api.close(); return;
    }
    try { await startPose(); } catch (e) {
      overlay(`<div class="lz-card"><div style="font-size:42px">⚠️</div><h2>인식 엔진 오류</h2><p>${esc(e.message || "")}<br>인터넷 연결을 확인하고 다시 열어주세요.</p><button class="sub" data-close>닫기</button></div>`);
      root.querySelector("[data-close]").onclick = () => api.close(); return;
    }
    if (opts.mode === "practice") { phase = "count"; startAt = Date.now() + 3000; overlay(""); }
    else { phase = "lobby"; lobby(); }
  }
  function lobby() {
    const rs = opts.data.readies() || [], meR = rs.some(r => r.by === opts.me), opR = rs.some(r => r.by === other());
    myReady = meR;
    overlay(`<div class="lz-card"><div style="font-size:42px">🎯</div><h2>${esc(nm(other()))}님과 레이저 태그</h2>
      <p>상대를 화면 가운데 조준선에 맞추고 <b>FIRE</b>!<br>머리를 맞추면 <b>헤드샷 ${HEAD}</b>, 몸은 ${BODY}. 체력 ${HP}을 먼저 깎으면 승리 · 3분</p>
      <p style="margin-top:6px">${meR ? "✅ 나 준비 완료" : "⬜ 나"} &nbsp; ${opR ? "✅ " : "⬜ "}${esc(nm(other()))}</p>
      ${meR ? `<button class="sub" disabled>상대를 기다리는 중…</button>` : `<button data-ready>준비 완료!</button>`}
      <div class="lz-safe">⚠️ 주변 장애물·계단·차도를 살피며 안전하게 놀아주세요</div></div>`);
    const b = root.querySelector("[data-ready]"); if (b) b.onclick = () => { b.disabled = true; b.textContent = "상대를 기다리는 중…"; try { audio = audio || new (window.AudioContext || window.webkitAudioContext)(); } catch { } opts.sendReady(); };
  }

  function fire() {
    if (phase !== "play") return;
    const now = performance.now(); if (now - lastFire < FIRE_GAP) return;
    if (reloading) return;
    if (ammo <= 0) { beep("empty"); reload(); return; }
    lastFire = now; ammo--; shots++; beep("fire"); vib(15);
    const t = target(), res = aimResult(t);
    fx.push({ k: "beam", t: now, res });
    if (res) {
      const dmg = res === "head" ? HEAD : BODY; hitsMine++; if (res === "head") heads++;
      fx.push({ k: "mark", t: now, txt: res === "head" ? `헤드샷! -${dmg}` : `명중 -${dmg}`, head: res === "head" });
      setTimeout(() => beep("hit"), 60); vib([20, 30, 40]);
      if (opts.mode === "duel") opts.sendHit(dmg, res === "head"); else practiceScore += dmg;
    }
    if (ammo === 0) setTimeout(reload, 250);
    hud();
  }
  function reload() { if (reloading || ammo === AMMO || phase !== "play") return; reloading = performance.now(); hud(); setTimeout(() => { ammo = AMMO; reloading = 0; hud(); }, RELOAD); }

  function hud() {
    const am = $("#lzAmmo"); am.innerHTML = Array.from({ length: AMMO }, (_, i) => `<i class="${i < ammo && !reloading ? "" : "off"}"></i>`).join("");
    $("#lzRl").textContent = reloading ? "장전 중…" : "재장전";
    if (opts.mode === "duel" && opts.game) {
      const c = compute(), me = c.hp[opts.me] ?? HP, op = c.hp[other()] ?? HP;
      $("#lzMeV").textContent = me; $("#lzMeB").style.width = me + "%"; $("#lzOpV").textContent = op; $("#lzOpB").style.width = op + "%";
    } else { $("#lzMeV").textContent = practiceScore + "점"; $("#lzMeB").style.width = "100%"; }
  }

  function draw(now) {
    const W = cv.width, H = cv.height, d = W / root.clientWidth;
    ctx.setTransform(1, 0, 0, 1, 0, 0); ctx.clearRect(0, 0, W, H);
    const t = target(), res = aimResult(t);
    if (t && (phase === "play" || phase === "count" || phase === "lobby")) {
      const vw = t.W, vh = t.H, s = Math.max(W / vw, H / vh), ox = (W - vw * s) / 2, oy = (H - vh * s) / 2;
      const X = x => ox + x * s, Y = y => oy + y * s, b = t.box;
      ctx.strokeStyle = res ? "#ff4d4d" : "#4dd4f0"; ctx.lineWidth = 3 * d; ctx.shadowColor = ctx.strokeStyle; ctx.shadowBlur = 12 * d;
      const x0 = X(b.x0), y0 = Y(b.y0), x1 = X(b.x1), y1 = Y(b.y1), L = Math.min(x1 - x0, y1 - y0) * .18;
      ctx.beginPath();
      [[x0, y0, 1, 1], [x1, y0, -1, 1], [x0, y1, 1, -1], [x1, y1, -1, -1]].forEach(([x, y, sx, sy]) => { ctx.moveTo(x + sx * L, y); ctx.lineTo(x, y); ctx.lineTo(x, y + sy * L); });
      ctx.stroke();
      if (t.head) { ctx.globalAlpha = .55; ctx.beginPath(); ctx.arc(X(t.head.x), Y(t.head.y), t.head.r * s, 0, Math.PI * 2); ctx.stroke(); ctx.globalAlpha = 1; }
      ctx.shadowBlur = 0;
    }
    // 조준선
    const cx = W / 2, cy = H / 2, r = 26 * d;
    ctx.strokeStyle = res === "head" ? "#ffd43b" : res ? "#ff4d4d" : "#ffffffdd"; ctx.lineWidth = 2.5 * d;
    ctx.beginPath(); ctx.arc(cx, cy, r, 0, Math.PI * 2); ctx.moveTo(cx - r * 1.6, cy); ctx.lineTo(cx - r * .5, cy); ctx.moveTo(cx + r * .5, cy); ctx.lineTo(cx + r * 1.6, cy); ctx.moveTo(cx, cy - r * 1.6); ctx.lineTo(cx, cy - r * .5); ctx.moveTo(cx, cy + r * .5); ctx.lineTo(cx, cy + r * 1.6); ctx.stroke();
    ctx.fillStyle = ctx.strokeStyle; ctx.beginPath(); ctx.arc(cx, cy, 3 * d, 0, Math.PI * 2); ctx.fill();
    // 효과
    fx = fx.filter(f => now - f.t < (f.k === "mark" ? 900 : 220));
    for (const f of fx) {
      const k = (now - f.t) / (f.k === "mark" ? 900 : 220);
      if (f.k === "beam") {
        ctx.strokeStyle = f.res ? "#ff6b6b" : "#4dd4f0"; ctx.lineWidth = (10 - 8 * k) * d; ctx.globalAlpha = 1 - k; ctx.shadowColor = ctx.strokeStyle; ctx.shadowBlur = 20 * d;
        ctx.beginPath(); ctx.moveTo(W * .82, H); ctx.lineTo(cx, cy); ctx.stroke(); ctx.shadowBlur = 0; ctx.globalAlpha = 1;
        if (f.res) { ctx.fillStyle = "#fff"; ctx.globalAlpha = 1 - k; ctx.beginPath(); ctx.arc(cx, cy, (12 + 30 * k) * d, 0, Math.PI * 2); ctx.fill(); ctx.globalAlpha = 1; }
      } else if (f.k === "mark") {
        ctx.globalAlpha = 1 - k * k; ctx.fillStyle = f.head ? "#ffd43b" : "#ff6b6b"; ctx.font = `900 ${Math.round((f.head ? 30 : 24) * d)}px Inter,sans-serif`; ctx.textAlign = "center";
        ctx.shadowColor = "#000"; ctx.shadowBlur = 8 * d; ctx.fillText(f.txt, cx, cy - (60 + 50 * k) * d); ctx.shadowBlur = 0; ctx.globalAlpha = 1;
      }
    }
  }

  function tick() {
    const now = performance.now(), wall = Date.now();
    // 사람 인식 (초당 약 10번)
    if (poseReady && !busy && video.readyState >= 2 && now - lastSend > 90) {
      busy = true; lastSend = now;
      pose.send({ image: video }).catch(() => { }).finally(() => { busy = false; });
    }
    if (opts.mode === "duel" && opts.game) {
      if (phase === "lobby") { const s = readyStart(); if (s) { startAt = s; phase = "count"; overlay(""); } }
      // 내가 맞았는지
      for (const h of opts.data.hits() || []) {
        if (seenHits.has(h.id)) continue; seenHits.add(h.id);
        if (h.by !== opts.me && phase === "play") { const fl = $(".lz-flash"); fl.classList.add("on"); setTimeout(() => fl.classList.remove("on"), 60); beep("hurt"); vib(h.head ? [80, 40, 120] : 120); fx.push({ k: "mark", t: now, txt: h.head ? `헤드샷 당함! -${h.dmg}` : `맞았어요 -${h.dmg}`, head: h.head }); }
      }
    }
    if (phase === "count") {
      const left = startAt - wall;
      if (left > 0) { const n = Math.ceil(left / 1000); $("#lzMid").innerHTML = ""; if (n !== tick._n) { tick._n = n; beep("tick"); } overlay(`<div class="lz-count">${n}</div>`); }
      else { phase = "play"; overlay(""); beep("hit"); vib(60); }
    }
    if (phase === "play") {
      const dur = opts.mode === "duel" ? DUR : PRACTICE, left = Math.max(0, startAt + dur - wall);
      $("#lzTime").textContent = `${Math.floor(left / 60000)}:${String(Math.floor(left / 1000) % 60).padStart(2, "0")}`;
      const res = aimResult(target());
      $("#lzMid").textContent = !lm || now - lmAt > 600 ? "사람을 찾는 중…" : res === "head" ? "🎯 헤드샷 조준!" : res ? "🎯 조준됨! 쏘세요" : "상대를 조준선에 맞춰요";
      if (opts.mode === "duel") { const c = compute(); if (c.ko || left === 0) end(c); }
      else if (left === 0) end(null);
    }
    hud();
  }
  function end(c) {
    if (endShown) return; endShown = true; phase = "done";
    const acc = shots ? Math.round(hitsMine / shots * 100) : 0;
    if (opts.mode === "practice") {
      overlay(`<div class="lz-card"><div style="font-size:46px">🏅</div><h2>연습 끝!</h2><div style="font:900 40px Inter">${practiceScore}점</div><p>명중 ${hitsMine}발 · 헤드샷 ${heads}발 · 정확도 ${acc}%</p><button data-again>다시 하기</button><button class="sub" data-close>닫기</button></div>`);
    } else {
      const me = opts.me, op = other();
      let winner = c.ko ? c.ko.winner : (c.hp[me] === c.hp[op] ? "draw" : c.hp[me] > c.hp[op] ? me : op);
      try { opts.finish({ winner, hp: c.hp, ko: !!c.ko }); } catch { }
      const win = winner === me, draw = winner === "draw";
      overlay(`<div class="lz-card"><div style="font-size:46px">${draw ? "🤝" : win ? "🏆" : "💥"}</div><h2>${draw ? "무승부!" : win ? "이겼어요!" : `${esc(nm(op))}님 승리!`}</h2>
        <p>${c.ko ? (win ? "상대 체력을 모두 깎았어요!" : "체력이 다 떨어졌어요") : "시간 종료"} · 남은 체력 나 ${c.hp[me]} / 상대 ${c.hp[op]}</p>
        <p>쏜 횟수 ${shots} · 명중 ${hitsMine} · 헤드샷 ${heads} · 정확도 ${acc}%</p>
        ${opts.onRematch ? `<button data-again>한 판 더</button>` : ""}<button class="sub" data-close>닫기</button></div>`);
    }
    vib([60, 60, 120]);
    const a = root.querySelector("[data-again]"); if (a) a.onclick = () => { if (opts.mode === "practice") boot(); else opts.onRematch && opts.onRematch(); };
    root.querySelector("[data-close]").onclick = () => api.close();
  }
  function loop() { if (!api.isOpen()) return; raf = requestAnimationFrame(loop); tick(); draw(performance.now()); }

  const api = {
    open(o) {
      opts = o || {}; if (!root) build(); root.style.display = "block"; resize(); hud();
      cancelAnimationFrame(raf); raf = requestAnimationFrame(loop); boot();
    },
    sync() { if (!api.isOpen()) return; if (phase === "lobby") lobby(); },
    setGame(g) { opts.game = g; },
    close(fromPop) {
      if (!root) return; cancelAnimationFrame(raf); stopCamera(); root.style.display = "none"; phase = "init";
      if (opts.onClose) try { opts.onClose(!!fromPop); } catch { }
    },
    isOpen() { return !!root && root.style.display !== "none"; },
    _state() { const t = target(); return { phase, lm: !!lm, aim: aimResult(t), box: t && t.box, head: t && t.head, ammo, shots, hitsMine, heads, practiceScore, hp: opts.mode === "duel" && opts.game ? compute().hp : null }; },
    _fire() { fire(); },
    logic: { compute: () => compute(), HEAD, BODY, HP, DUR },
  };
  window.WooriLaser = api;
})();

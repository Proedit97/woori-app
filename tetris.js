// 우리기록 · 블록 쌓기 (떨어지는 블록으로 줄을 채워 지우는 퍼즐)
// window.WooriBlocks.open({ best, onEnd(score, lines, level), onClose(fromPop) }) / close()
(function () {
  "use strict";
  const COLS = 10, ROWS = 20, HIDDEN = 2;
  const SHAPES = {
    I: [[0, 1], [1, 1], [2, 1], [3, 1]], O: [[1, 0], [2, 0], [1, 1], [2, 1]], T: [[1, 0], [0, 1], [1, 1], [2, 1]],
    S: [[1, 0], [2, 0], [0, 1], [1, 1]], Z: [[0, 0], [1, 0], [1, 1], [2, 1]], J: [[0, 0], [0, 1], [1, 1], [2, 1]], L: [[2, 0], [0, 1], [1, 1], [2, 1]],
  };
  const COLORS = { I: "#4dd4f0", O: "#ffd43b", T: "#b57bff", S: "#69db7c", Z: "#ff6b81", J: "#5c8dff", L: "#ff9f43" };
  const LINE_PTS = [0, 100, 300, 500, 800];
  const KICKS = [[0, 0], [-1, 0], [1, 0], [0, -1], [-2, 0], [2, 0], [-1, -1], [1, -1]];

  let root, cv, ctx, nx, nctx, hd, hctx, raf = 0, running = false, opts = {};
  let board, piece, bag, queue, hold, holdUsed, score, lines, level, over, paused, dropAcc, lockAcc, lastT, clearing, clearT;
  let cell = 20, offX = 0, offY = 0, dpr = 1;

  const $ = s => root.querySelector(s);
  const shapeSize = t => (t === "I" ? 4 : t === "O" ? 4 : 3);
  function cells(p) {
    const n = shapeSize(p.t), out = [];
    for (const [x, y] of SHAPES[p.t]) {
      let rx = x, ry = y;
      for (let i = 0; i < p.r; i++) { const t = rx; rx = n - 1 - ry; ry = t; }
      if (p.t === "O") { rx = x; ry = y; }
      out.push([p.x + rx, p.y + ry]);
    }
    return out;
  }
  function fits(p) { return cells(p).every(([x, y]) => x >= 0 && x < COLS && y < ROWS + HIDDEN && (y < 0 || !board[y][x])); }
  function nextType() { if (!bag.length) bag = Object.keys(SHAPES).sort(() => Math.random() - .5); return bag.pop(); }
  function spawn(t) {
    const p = { t: t || queue.shift(), r: 0, x: 3, y: 0 };
    if (!t) queue.push(nextType());
    if (p.t === "O") p.x = 3;
    if (!fits(p)) { piece = p; return gameOver(); }
    piece = p; holdUsed = false; lockAcc = 0; dropAcc = 0;
  }
  const speed = () => Math.max(60, 800 * Math.pow(0.82, level - 1));

  function css() {
    if (document.getElementById("blocks-css")) return;
    const st = document.createElement("style"); st.id = "blocks-css";
    st.textContent = `
#blocks{position:fixed;inset:0;z-index:70;background:linear-gradient(170deg,#1c1b33,#2b2350);display:flex;flex-direction:column;touch-action:none;user-select:none;-webkit-user-select:none;color:#f4f0ff;font-family:Inter,"Noto Sans KR",sans-serif;padding-top:env(safe-area-inset-top);padding-bottom:env(safe-area-inset-bottom)}
#blocks .bk-top{display:flex;align-items:center;gap:10px;padding:10px 14px}
#blocks .bk-x,#blocks .bk-p{width:36px;height:36px;border-radius:12px;background:#ffffff1a;border:0;color:#fff;font-size:16px}
#blocks .bk-sc{flex:1}#blocks .bk-sc b{font-size:24px;font-weight:800;display:block;line-height:1}#blocks .bk-sc small{font-size:12px;opacity:.7}
#blocks .bk-main{flex:1;display:flex;gap:10px;padding:0 12px;min-height:0}
#blocks .bk-stage{flex:1;position:relative;min-width:0}
#blocks .bk-stage canvas{position:absolute;inset:0;width:100%;height:100%}
#blocks .bk-side{width:70px;display:flex;flex-direction:column;gap:8px;font-size:11px;font-weight:700;opacity:.9}
#blocks .bk-side canvas{width:70px;background:#ffffff10;border-radius:12px}
#blocks .bk-side .st{background:#ffffff10;border-radius:12px;padding:8px;text-align:center}#blocks .bk-side .st b{display:block;font-size:16px}
#blocks .bk-pad{display:grid;grid-template-columns:repeat(5,1fr);gap:8px;padding:10px 12px 12px}
#blocks .bk-pad button{height:54px;border-radius:16px;border:0;background:#ffffff1c;color:#fff;font-size:22px;font-weight:800;touch-action:manipulation}
#blocks .bk-pad button:active{background:#ffffff38}
#blocks .bk-pad .hd{font-size:13px}
#blocks .bk-over{position:absolute;inset:0;background:#0009;display:none;align-items:center;justify-content:center;z-index:3}
#blocks .bk-over.on{display:flex}
#blocks .bk-card{background:#fff;color:#241f3d;border-radius:24px;padding:24px 22px;width:min(300px,86%);text-align:center}
#blocks .bk-card h2{margin:0 0 4px;font-size:22px}#blocks .bk-card .big{font-size:42px;font-weight:800;margin:6px 0}
#blocks .bk-card .nb{display:inline-block;background:#ffe066;border-radius:999px;padding:4px 12px;font-weight:800;font-size:13px}
#blocks .bk-card button{display:block;width:100%;border:0;border-radius:14px;padding:14px;font-weight:800;font-size:15px;margin-top:10px}
#blocks .bk-again{background:#7b61ff;color:#fff}#blocks .bk-close{background:#eee9ff;color:#241f3d}
#blocks .bk-help{position:absolute;left:0;right:0;bottom:8px;text-align:center;font-size:11px;opacity:.6;pointer-events:none;transition:opacity .6s}`;
    document.head.appendChild(st);
  }

  function build() {
    css();
    root = document.createElement("div"); root.id = "blocks";
    root.innerHTML = `<div class="bk-top"><button class="bk-x" aria-label="닫기">✕</button><div class="bk-sc"><b id="bkScore">0</b><small id="bkBest"></small></div><button class="bk-p" aria-label="일시정지">⏸</button></div>
      <div class="bk-main"><div class="bk-stage"><canvas id="bkCv"></canvas><div class="bk-help" id="bkHelp">화면 탭: 회전 · 좌우로 밀기: 이동 · 아래로 휙: 바로 내리기</div>
        <div class="bk-over"><div class="bk-card"><h2 id="bkOverT">게임 끝!</h2><div id="bkNew"></div><div class="big" id="bkFinal">0</div><div id="bkInfo" style="font-size:14px;opacity:.75"></div><button class="bk-again">다시 하기</button><button class="bk-close">그만하기</button></div></div></div>
        <div class="bk-side"><div>홀드</div><canvas id="bkHold" width="140" height="100"></canvas><div>다음</div><canvas id="bkNext" width="140" height="300"></canvas><div class="st">레벨<b id="bkLv">1</b></div><div class="st">줄<b id="bkLn">0</b></div></div></div>
      <div class="bk-pad"><button data-k="hold" class="hd">홀드</button><button data-k="left">◀</button><button data-k="rot">⟳</button><button data-k="right">▶</button><button data-k="hard">⤓</button></div>`;
    document.body.appendChild(root);
    cv = $("#bkCv"); ctx = cv.getContext("2d");
    nx = $("#bkNext"); nctx = nx.getContext("2d"); hd = $("#bkHold"); hctx = hd.getContext("2d");
    $(".bk-x").onclick = () => api.close();
    $(".bk-close").onclick = () => api.close();
    $(".bk-again").onclick = () => start();
    $(".bk-p").onclick = () => togglePause();
    // 버튼 (누르고 있으면 반복)
    root.querySelectorAll(".bk-pad button").forEach(b => {
      let t1 = 0, t2 = 0;
      const stop = () => { clearTimeout(t1); clearInterval(t2); };
      b.addEventListener("pointerdown", e => {
        e.preventDefault(); act(b.dataset.k);
        if (b.dataset.k === "left" || b.dataset.k === "right") t1 = setTimeout(() => { t2 = setInterval(() => act(b.dataset.k), 55); }, 180);
      });
      ["pointerup", "pointerleave", "pointercancel"].forEach(ev => b.addEventListener(ev, stop));
    });
    // 화면 제스처
    const st = $(".bk-stage");
    let sx = 0, sy = 0, lx = 0, ly = 0, moved = false, t0 = 0, soft = false;
    st.addEventListener("pointerdown", e => { if (e.target.closest(".bk-over") || over || paused) { t0 = 0; return; } sx = lx = e.clientX; sy = ly = e.clientY; moved = false; soft = false; t0 = performance.now(); try { st.setPointerCapture(e.pointerId); } catch { } });
    st.addEventListener("pointermove", e => {
      if (!t0) return;
      const step = Math.max(18, cell * .9);
      while (e.clientX - lx > step) { act("right"); lx += step; moved = true; }
      while (lx - e.clientX > step) { act("left"); lx -= step; moved = true; }
      while (e.clientY - ly > step) { act("soft"); ly += step; moved = true; soft = true; }
    });
    st.addEventListener("pointerup", e => {
      if (!t0) return; const dt = performance.now() - t0, dy = e.clientY - sy, dx = e.clientX - sx; t0 = 0;
      if (dy > 60 && dt < 260 && Math.abs(dy) > Math.abs(dx) * 1.5) { act("hard"); return; }
      if (!moved && Math.abs(dx) < 10 && Math.abs(dy) < 10) act("rot");
    });
    st.addEventListener("pointercancel", () => { t0 = 0; });
    window.addEventListener("keydown", e => {
      if (!api.isOpen()) return;
      const k = { ArrowLeft: "left", ArrowRight: "right", ArrowDown: "soft", ArrowUp: "rot", " ": "hard", c: "hold", C: "hold", z: "rotl", Z: "rotl", p: "pause", P: "pause", Escape: "pause" }[e.key];
      if (k) { e.preventDefault(); k === "pause" ? togglePause() : act(k); }
    });
    window.addEventListener("resize", resize);
    document.addEventListener("visibilitychange", () => { if (document.hidden && api.isOpen() && !over) { paused = true; } lastT = 0; });
  }

  function resize() {
    if (!root) return;
    const st = $(".bk-stage"), w = st.clientWidth, h = st.clientHeight;
    dpr = Math.min(2, window.devicePixelRatio || 1);
    cv.width = Math.round(w * dpr); cv.height = Math.round(h * dpr);
    cell = Math.floor(Math.min(w / COLS, h / ROWS));
    offX = Math.floor((w - cell * COLS) / 2); offY = Math.floor((h - cell * ROWS) / 2);
  }

  function start() {
    board = Array.from({ length: ROWS + HIDDEN }, () => Array(COLS).fill(null));
    bag = []; queue = [nextType(), nextType(), nextType()]; hold = null; holdUsed = false;
    score = 0; lines = 0; level = 1; over = false; paused = false; clearing = null; lastT = 0;
    $(".bk-over").classList.remove("on"); $("#bkHelp").style.opacity = 1;
    setTimeout(() => { if ($("#bkHelp")) $("#bkHelp").style.opacity = 0; }, 4000);
    spawn(); hud();
    if (!running) { running = true; raf = requestAnimationFrame(loop); }
  }

  function act(k) {
    if (over || !piece || clearing) return;
    if (paused) { if (k !== "pause") return; }
    const p = { ...piece };
    if (k === "left" || k === "right") { p.x += k === "left" ? -1 : 1; if (fits(p)) { piece = p; resetLock(); } }
    else if (k === "rot" || k === "rotl") { p.r = (p.r + (k === "rot" ? 1 : 3)) % 4; for (const [dx, dy] of KICKS) { const q = { ...p, x: p.x + dx, y: p.y + dy }; if (fits(q)) { piece = q; resetLock(); break; } } }
    else if (k === "soft") { p.y++; if (fits(p)) { piece = p; score += 1; dropAcc = 0; hud(); } }
    else if (k === "hard") { let n = 0; while (fits({ ...piece, y: piece.y + 1 })) { piece.y++; n++; } score += n * 2; lock(); }
    else if (k === "hold") {
      if (holdUsed) return;
      const cur = piece.t; if (hold) { spawn(hold); } else spawn(); hold = cur; holdUsed = true; hud();
    }
  }
  function resetLock() { if (!fits({ ...piece, y: piece.y + 1 })) lockAcc = Math.max(0, lockAcc - 250); }

  function lock() {
    for (const [x, y] of cells(piece)) { if (y >= 0) board[y][x] = piece.t; }
    if (cells(piece).every(([, y]) => y < HIDDEN)) return gameOver();
    const full = []; board.forEach((row, y) => { if (row.every(Boolean)) full.push(y); });
    piece = null;
    if (full.length) { clearing = full; clearT = performance.now(); try { navigator.vibrate && navigator.vibrate(full.length * 15); } catch { } }
    else spawn();
    hud();
  }
  function finishClear() {
    const n = clearing.length;
    board = board.filter((_, y) => !clearing.includes(y));
    while (board.length < ROWS + HIDDEN) board.unshift(Array(COLS).fill(null));
    score += LINE_PTS[n] * level; lines += n;
    level = 1 + Math.floor(lines / 10);
    clearing = null; spawn(); hud();
  }

  function gameOver() {
    if (over) return; over = true;
    const prev = opts.best || 0, isNew = score > prev && score > 0;
    $("#bkOverT").textContent = "게임 끝!";
    $("#bkFinal").textContent = score.toLocaleString("ko-KR") + "점";
    $("#bkNew").innerHTML = isNew ? `<span class="nb">🎉 최고 기록!</span>` : "";
    $("#bkInfo").textContent = `${lines}줄 · 레벨 ${level}`;
    $(".bk-over").classList.add("on");
    $(".bk-again").style.display = ""; $(".bk-close").textContent = "그만하기";
    if (isNew) opts.best = score;
    try { opts.onEnd && opts.onEnd(score, lines, level); } catch (e) { console.warn(e); }
  }
  function togglePause() {
    if (over) return; paused = !paused;
    if (paused) { $("#bkOverT").textContent = "잠깐 멈춤"; $("#bkNew").innerHTML = ""; $("#bkFinal").textContent = score.toLocaleString("ko-KR") + "점"; $("#bkInfo").textContent = "계속하려면 아래 버튼을 눌러요"; $(".bk-again").style.display = "none"; $(".bk-close").textContent = "계속하기"; $(".bk-close").onclick = () => togglePause(); $(".bk-over").classList.add("on"); }
    else { $(".bk-over").classList.remove("on"); $(".bk-close").onclick = () => api.close(); $(".bk-again").style.display = ""; lastT = 0; }
  }

  function hud() {
    $("#bkScore").textContent = score.toLocaleString("ko-KR");
    $("#bkBest").textContent = "최고 " + Math.max(opts.best || 0, score).toLocaleString("ko-KR");
    $("#bkLv").textContent = level; $("#bkLn").textContent = lines;
    drawMini(nctx, nx, queue.slice(0, 3)); drawMini(hctx, hd, hold ? [hold] : [], holdUsed);
  }

  function block(c, x, y, s, color, alpha) {
    c.globalAlpha = alpha == null ? 1 : alpha;
    c.fillStyle = color; c.fillRect(x + 1, y + 1, s - 2, s - 2);
    c.fillStyle = "#ffffff55"; c.fillRect(x + 1, y + 1, s - 2, Math.max(2, s * .18));
    c.fillStyle = "#00000030"; c.fillRect(x + 1, y + s - Math.max(2, s * .16) - 1, s - 2, Math.max(2, s * .16));
    c.globalAlpha = 1;
  }
  function drawMini(c, el, types, dim) {
    c.setTransform(1, 0, 0, 1, 0, 0); c.clearRect(0, 0, el.width, el.height);
    const s = 22, slot = el.height / Math.max(1, types.length === 1 && el.height < 150 ? 1 : 3);
    types.forEach((t, i) => {
      const cs = SHAPES[t], xs = cs.map(v => v[0]), ys = cs.map(v => v[1]);
      const w = (Math.max(...xs) - Math.min(...xs) + 1) * s, h = (Math.max(...ys) - Math.min(...ys) + 1) * s;
      const ox = (el.width - w) / 2 - Math.min(...xs) * s, oy = i * slot + (slot - h) / 2 - Math.min(...ys) * s;
      cs.forEach(([x, y]) => block(c, ox + x * s, oy + y * s, s, COLORS[t], dim ? .35 : 1));
    });
  }

  function draw(now) {
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.clearRect(0, 0, cv.width, cv.height);
    ctx.translate(offX, offY);
    ctx.fillStyle = "#0f0e1f"; ctx.fillRect(0, 0, cell * COLS, cell * ROWS);
    ctx.strokeStyle = "#ffffff0d"; ctx.lineWidth = 1;
    for (let x = 1; x < COLS; x++) { ctx.beginPath(); ctx.moveTo(x * cell + .5, 0); ctx.lineTo(x * cell + .5, cell * ROWS); ctx.stroke(); }
    for (let y = 1; y < ROWS; y++) { ctx.beginPath(); ctx.moveTo(0, y * cell + .5); ctx.lineTo(cell * COLS, y * cell + .5); ctx.stroke(); }
    for (let y = HIDDEN; y < ROWS + HIDDEN; y++) for (let x = 0; x < COLS; x++) {
      const t = board[y][x]; if (!t) continue;
      if (clearing && clearing.includes(y)) { const k = Math.min(1, (now - clearT) / 260); block(ctx, x * cell, (y - HIDDEN) * cell, cell, "#ffffff", 1 - k); }
      else block(ctx, x * cell, (y - HIDDEN) * cell, cell, COLORS[t]);
    }
    if (piece && !over) {
      let g = { ...piece }; while (fits({ ...g, y: g.y + 1 })) g.y++;
      for (const [x, y] of cells(g)) if (y >= HIDDEN) { ctx.strokeStyle = COLORS[piece.t] + "aa"; ctx.lineWidth = 2; ctx.strokeRect(x * cell + 2, (y - HIDDEN) * cell + 2, cell - 4, cell - 4); }
      for (const [x, y] of cells(piece)) if (y >= HIDDEN) block(ctx, x * cell, (y - HIDDEN) * cell, cell, COLORS[piece.t]);
    }
    ctx.strokeStyle = "#ffffff30"; ctx.lineWidth = 2; ctx.strokeRect(0, 0, cell * COLS, cell * ROWS);
  }

  function loop(now) {
    if (!running) return;
    raf = requestAnimationFrame(loop);
    if (!lastT) lastT = now;
    const dt = Math.min(100, now - lastT); lastT = now;
    if (!over && !paused && !document.hidden) {
      if (clearing) { if (now - clearT > 280) finishClear(); }
      else if (piece) {
        const grounded = !fits({ ...piece, y: piece.y + 1 });
        if (grounded) { lockAcc += dt; if (lockAcc > 500) lock(); }
        else { dropAcc += dt; while (piece && dropAcc >= speed()) { dropAcc -= speed(); if (fits({ ...piece, y: piece.y + 1 })) piece.y++; } }
      }
    }
    draw(now);
  }

  const api = {
    open(o) { opts = o || {}; if (!root) build(); root.style.display = "flex"; resize(); start(); },
    close(fromPop) {
      if (!root) return; running = false; cancelAnimationFrame(raf); root.style.display = "none";
      if (opts.onClose) try { opts.onClose(!!fromPop); } catch { }
    },
    isOpen() { return !!root && root.style.display !== "none"; },
    _state() { return { score, lines, level, over, paused, piece: piece && piece.t, filled: board ? board.flat().filter(Boolean).length : 0 }; },
    _act(k) { act(k); },
    _fillRows(n) { for (let i = 0; i < n; i++) { const y = ROWS + HIDDEN - 1 - i; board[y] = Array(COLS).fill("J"); board[y][0] = null; } },
    _fullRows(n) { for (let i = 0; i < n; i++) { board[ROWS + HIDDEN - 1 - i] = Array(COLS).fill("L"); } },
    _end() { gameOver(); },
  };
  window.WooriBlocks = api;
})();

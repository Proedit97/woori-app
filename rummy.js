// 우리기록 · 러미 타일 (숫자 타일로 그룹/런을 만들어 손패를 먼저 비우는 2인 보드게임)
// window.WooriRummy.open({ game, me, names, save(game), onClose(fromPop) }) · update(game) · close()
(function () {
  "use strict";
  const COLORS = ["#e03131", "#1971c2", "#e8890c", "#212529"];
  const CNAME = ["빨강", "파랑", "주황", "검정"];
  const HAND = 14, MELD = 30, JOKER_PTS = 30;

  // ---------- 타일 ----------
  const isJ = id => id >= 104;
  const tc = id => Math.floor((id % 52) / 13);
  const tn = id => (id % 52) % 13 + 1;
  const tileVal = id => isJ(id) ? JOKER_PTS : tn(id);

  // 세트 판정 → { ok, kind:"group"|"run", value, order:[ids 표시 순서] }
  function setInfo(ids) {
    const bad = { ok: false, value: 0, order: sortLoose(ids) };
    if (!ids || ids.length < 3) return bad;
    const js = ids.filter(isJ), ns = ids.filter(i => !isJ(i));
    if (!ns.length) return bad;
    // 그룹: 같은 숫자, 서로 다른 색, 최대 4장
    const n0 = tn(ns[0]);
    if (ids.length <= 4 && ns.every(i => tn(i) === n0) && new Set(ns.map(tc)).size === ns.length) {
      return { ok: true, kind: "group", value: n0 * ids.length, order: [...ns.sort((a, b) => tc(a) - tc(b)), ...js] };
    }
    // 런: 같은 색, 연속 숫자(1~13, 이어붙기 없음), 조커로 빈칸 채우기
    const c0 = tc(ns[0]);
    if (ns.every(i => tc(i) === c0) && new Set(ns.map(tn)).size === ns.length && ids.length <= 13) {
      const nums = ns.map(tn).sort((a, b) => a - b), lo = nums[0], hi = nums[nums.length - 1];
      const gaps = hi - lo + 1 - ns.length;
      if (gaps <= js.length) {
        let extra = js.length - gaps, start = lo, end = hi + extra;
        if (end > 13) { start -= end - 13; end = 13; }
        if (start >= 1) {
          const byN = {}; ns.forEach(i => byN[tn(i)] = i);
          const jq = [...js], order = [];
          let value = 0;
          for (let v = start; v <= end; v++) { order.push(byN[v] != null ? byN[v] : jq.shift()); value += v; }
          return { ok: true, kind: "run", value, order };
        }
      }
    }
    return bad;
  }
  function sortLoose(ids) { return [...(ids || [])].sort((a, b) => (isJ(a) - isJ(b)) || (tc(a) - tc(b)) || (tn(a) - tn(b))); }

  function shuffle(a) { for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a; }
  function newGame(players) {
    const pool = shuffle([...Array(106).keys()]);
    const hands = {}; players.forEach(p => hands[p] = pool.splice(0, HAND));
    const melded = {}; players.forEach(p => melded[p] = false);
    return { type: "rummy", status: "playing", players, turn: players[Math.floor(Math.random() * 2)], pool, hands, table: [], melded, turnNo: 1, passes: 0, winner: null, log: [], started: Date.now() };
  }
  const handSum = h => (h || []).reduce((s, id) => s + tileVal(id), 0);
  const key = set => [...set].sort((a, b) => a - b).join(",");

  // 턴 검사: before(턴 시작 상태)와 work(지금 상태) 비교
  function validateTurn(before, work, me) {
    const h0 = before.hands[me], h1 = work.hands[me];
    const played = h0.filter(id => !h1.includes(id));
    if (!played.length) return { ok: false, msg: "이번 턴에 낸 타일이 없어요" };
    const tbl0 = before.table.flat(), tbl1 = work.table.flat();
    if (!tbl0.every(id => tbl1.includes(id))) return { ok: false, msg: "바닥에 있던 타일은 손으로 가져올 수 없어요" };
    if (!before.melded[me]) {
      const oldKeys = new Set(before.table.map(key));
      const keep = work.table.filter(s => oldKeys.has(key(s)));
      if (keep.length !== before.table.length) return { ok: false, msg: "첫 등록 전에는 바닥 세트를 건드릴 수 없어요" };
      const fresh = work.table.filter(s => !oldKeys.has(key(s)));
      if (fresh.some(s => s.some(id => !h0.includes(id)))) return { ok: false, msg: "첫 등록은 내 손패로만 만들어야 해요" };
    }
    for (const s of work.table) if (!setInfo(s).ok) return { ok: false, msg: "올바르지 않은 세트가 있어요 (빨간 테두리)" };
    if (!before.melded[me]) {
      const oldKeys = new Set(before.table.map(key));
      const fresh = work.table.filter(s => !oldKeys.has(key(s)));
      const pts = fresh.reduce((t, s) => t + setInfo(s).value, 0);
      if (pts < MELD) return { ok: false, msg: `첫 등록은 ${MELD}점 이상이어야 해요 (지금 ${pts}점)` };
    }
    return { ok: true, played };
  }
  function meldPoints(before, work, me) {
    const oldKeys = new Set(before.table.map(key));
    return work.table.filter(s => !oldKeys.has(key(s)) && s.every(id => before.hands[me].includes(id))).reduce((t, s) => t + (setInfo(s).ok ? setInfo(s).value : 0), 0);
  }
  const other = (g, me) => g.players.find(p => p !== me);
  function finishTurn(g, me, played) {
    g.melded[me] = true; g.passes = 0;
    g.log = [...(g.log || []).slice(-19), { by: me, t: "play", n: played.length, at: Date.now() }];
    if (!g.hands[me].length) { g.status = "done"; g.winner = me; g.ended = Date.now(); }
    else { g.turn = other(g, me); g.turnNo++; }
    return g;
  }
  function drawTurn(g, me) {
    if (g.pool.length) { g.hands[me].push(g.pool.pop()); g.passes = 0; g.log = [...(g.log || []).slice(-19), { by: me, t: "draw", at: Date.now() }]; }
    else {
      g.passes = (g.passes || 0) + 1; g.log = [...(g.log || []).slice(-19), { by: me, t: "pass", at: Date.now() }];
      if (g.passes >= 2) { // 더미가 바닥나고 둘 다 못 내면 손패 점수가 낮은 쪽이 승리
        const [a, b] = g.players, sa = handSum(g.hands[a]), sb = handSum(g.hands[b]);
        g.status = "done"; g.winner = sa === sb ? "draw" : sa < sb ? a : b; g.ended = Date.now(); return g;
      }
    }
    g.turn = other(g, me); g.turnNo++;
    return g;
  }

  // ---------- 연습용 봇 ----------
  function findSets(hand) {
    const ns = hand.filter(i => !isJ(i)), used = new Set(), sets = [];
    // 런 먼저 (색별 연속 숫자)
    for (let c = 0; c < 4; c++) {
      const byN = {}; ns.filter(i => tc(i) === c).forEach(i => { if (byN[tn(i)] == null) byN[tn(i)] = i; });
      let run = [];
      for (let v = 1; v <= 14; v++) {
        if (byN[v] != null && !used.has(byN[v])) run.push(byN[v]);
        else { if (run.length >= 3) { sets.push(run); run.forEach(i => used.add(i)); } run = []; }
      }
    }
    // 그룹 (같은 숫자, 다른 색)
    for (let v = 1; v <= 13; v++) {
      const g = [], cs = new Set();
      ns.filter(i => tn(i) === v && !used.has(i)).forEach(i => { if (!cs.has(tc(i))) { cs.add(tc(i)); g.push(i); } });
      if (g.length >= 3) { sets.push(g); g.forEach(i => used.add(i)); }
    }
    return sets;
  }
  function botMove(g, bot) {
    const before = JSON.parse(JSON.stringify(g)), w = JSON.parse(JSON.stringify(g)), hand = w.hands[bot];
    const sets = findSets(hand);
    const take = ids => { w.hands[bot] = w.hands[bot].filter(i => !ids.includes(i)); };
    if (!w.melded[bot]) {
      const pts = sets.reduce((t, s) => t + setInfo(s).value, 0);
      if (pts >= MELD) { sets.forEach(s => { w.table.push(s); take(s); }); }
    } else {
      sets.forEach(s => { w.table.push(s); take(s); });
      // 바닥 세트 끝에 한 장씩 붙이기
      let again = true;
      while (again) {
        again = false;
        for (const id of [...w.hands[bot]]) {
          for (const s of w.table) { const t = [...s, id]; if (setInfo(t).ok) { s.push(id); take([id]); again = true; break; } }
        }
      }
    }
    const v = validateTurn(before, w, bot);
    if (v.ok) return finishTurn(w, bot, v.played);
    return drawTurn(JSON.parse(JSON.stringify(g)), bot);
  }

  // ---------- 화면 ----------
  let chatOpen = false, chatSeen = 0, chatKnown = null, opCount = null, opDiff = 0, root, opts = {}, G = null, before = null, W = null, sel = new Set(), sortMode = "color", me = null, botTimer = 0, msgT = 0;
  const $ = s => root.querySelector(s);
  let main = null;
  const QUICK_E = ["👍", "😂", "😱", "🔥", "❤️", "🤔", "😭"];
  const QUICK_T = ["빨리 해~ 😆", "오 잘했다!", "그거 내가 하려던 건데!", "봐줘 🥺", "이번 판은 내가 이긴다", "고민 중…"];
  const isEmo = t => /^\p{Extended_Pictographic}(\uFE0F|\u200D\p{Extended_Pictographic})*$/u.test(t);
  function chatMsgs() { try { return (opts.chat && opts.chat.list()) || []; } catch { return []; } }
  function unread() { return chatMsgs().filter(m => !m.mine && m.at > chatSeen).length; }
  function seeKey() { return "wr_rmchat_seen_" + (G && G.id); }
  function markSeen() { const l = chatMsgs(); chatSeen = l.length ? Math.max(chatSeen, l[l.length - 1].at) : chatSeen; try { localStorage.setItem(seeKey(), String(chatSeen)); } catch { } }
  function toggleChat(on) {
    chatOpen = on; const p = root.querySelector(".rm-chatp"); p.classList.toggle("on", on);
    if (on) { renderChat(); markSeen(); render(); setTimeout(() => { const l = p.querySelector(".rc-list"); l.scrollTop = l.scrollHeight; }, 30); }
    else { const i = p.querySelector("input"); if (i) i.blur(); }
  }
  function renderChat() {
    const list = root.querySelector(".rc-list"), msgs = chatMsgs();
    const near = list.scrollHeight - list.scrollTop - list.clientHeight < 60;
    list.innerHTML = msgs.length ? msgs.map(m => { const t = new Date(m.at).toLocaleTimeString("ko-KR", { hour: "numeric", minute: "2-digit" }); return `<div class="rc-m ${m.mine ? "me" : "you"} ${isEmo(m.text) ? "emo" : ""}">${esc(m.text)}</div><div class="rc-t ${m.mine ? "me" : ""}">${m.mine ? "" : esc(m.name) + " · "}${t}</div>`; }).join("") : `<div class="rc-empty">게임하면서 수다 떨어요 💬<br>아래 버튼으로 빠르게 보낼 수도 있어요</div>`;
    if (near) list.scrollTop = list.scrollHeight;
  }
  function sendChat(t) {
    if (!opts.chat) return; t = String(t).slice(0, 200);
    try { opts.chat.send(t); } catch (e) { console.warn(e); }
    if (isEmo(t)) floatEmo(t, true);
  }
  function floatEmo(e, mine) {
    const el = document.createElement("div"); el.className = "rm-float"; el.textContent = e;
    el.style.left = (mine ? 62 + Math.random() * 18 : 12 + Math.random() * 18) + "%"; el.style.top = "55%";
    root.appendChild(el); setTimeout(() => el.remove(), 1900);
  }
  function bubble(m) {
    const box = root.querySelector(".rm-bubbles"); const el = document.createElement("div"); el.className = "rm-bub";
    el.innerHTML = `<b>${esc(m.name)}</b>${esc(m.text)}`; box.appendChild(el); setTimeout(() => el.remove(), 3900);
    while (box.children.length > 3) box.firstChild.remove();
  }
  const clone = o => JSON.parse(JSON.stringify(o));
  const myTurn = () => G && G.status === "playing" && G.turn === me;
  const nm = id => (opts.names && opts.names[id]) || (id === "bot" ? "연습 상대" : "상대");

  function css() {
    if (document.getElementById("rummy-css")) return;
    const st = document.createElement("style"); st.id = "rummy-css";
    st.textContent = `
#rummy{position:fixed;inset:0;z-index:70;background:radial-gradient(120% 80% at 50% 0%,#2f6f5a,#1b4436);display:flex;flex-direction:column;color:#fff;font-family:Inter,"Noto Sans KR",sans-serif;user-select:none;-webkit-user-select:none;padding-top:env(safe-area-inset-top);padding-bottom:env(safe-area-inset-bottom)}
#rummy .rm-top{display:flex;align-items:center;gap:10px;padding:10px 12px}
#rummy .rm-x{width:36px;height:36px;border-radius:12px;background:#ffffff22;border:0;color:#fff;font-size:16px;flex:none}
#rummy .rm-op{flex:1;min-width:0}#rummy .rm-op b{display:block;font-size:15px}#rummy .rm-op small{opacity:.8;font-size:12px}
#rummy .rm-pool{background:#0003;border-radius:12px;padding:6px 10px;font-size:12px;text-align:center;flex:none}#rummy .rm-pool b{display:block;font-size:16px}
#rummy .rm-chatb{width:40px;height:36px;border-radius:12px;background:#ffffff22;border:0;color:#fff;font-size:18px;position:relative;flex:none}
#rummy .rm-chatb i{position:absolute;top:-5px;right:-5px;min-width:18px;height:18px;border-radius:9px;background:#ff4d6d;color:#fff;font:800 11px Inter,sans-serif;font-style:normal;display:grid;place-items:center;padding:0 4px}
#rummy .rm-chatp{position:absolute;left:0;right:0;bottom:0;height:min(62%,520px);background:#fffdf8;color:#2b2420;border-radius:22px 22px 0 0;box-shadow:0 -10px 30px #0006;display:flex;flex-direction:column;z-index:8;padding-bottom:env(safe-area-inset-bottom);transform:translateY(105%);transition:transform .28s cubic-bezier(.2,.9,.3,1)}
#rummy .rm-chatp.on{transform:none}
#rummy .rc-head{display:flex;align-items:center;padding:12px 14px 8px;font-weight:800}
#rummy .rc-head button{margin-left:auto;width:32px;height:32px;border-radius:10px;border:0;background:#f1ebe2;font-size:15px;color:#2b2420}
#rummy .rc-list{flex:1;overflow:auto;padding:4px 12px 8px;display:flex;flex-direction:column;gap:6px}
#rummy .rc-m{max-width:78%;padding:8px 12px;border-radius:16px;font-size:14px;line-height:1.4;word-break:break-word;white-space:pre-wrap}
#rummy .rc-m.me{align-self:flex-end;background:#7b61ff;color:#fff;border-bottom-right-radius:5px}
#rummy .rc-m.you{align-self:flex-start;background:#efe8dd;border-bottom-left-radius:5px}
#rummy .rc-m.emo{background:none;font-size:34px;padding:0 4px}
#rummy .rc-t{font-size:10px;opacity:.55;margin:-2px 4px 2px}#rummy .rc-t.me{align-self:flex-end}
#rummy .rc-empty{margin:auto;opacity:.55;font-size:13px;text-align:center}
#rummy .rc-quick{display:flex;gap:6px;overflow-x:auto;padding:6px 12px;flex:none}
#rummy .rc-quick button{flex:none;border:0;border-radius:999px;background:#f1ebe2;padding:7px 11px;font-size:13px;font-weight:700;color:#2b2420}
#rummy .rc-quick .e{font-size:18px;padding:4px 9px}
#rummy .rc-in{display:flex;gap:8px;padding:6px 12px 12px;flex:none}
#rummy .rc-in input{flex:1;border:1px solid #e3d9cb;border-radius:14px;padding:11px 12px;font-size:15px;outline:none;background:#fff;color:#2b2420}
#rummy .rc-in button{border:0;border-radius:14px;background:#7b61ff;color:#fff;font-weight:800;padding:0 16px}
#rummy .rm-bubbles{position:absolute;left:12px;right:12px;top:calc(env(safe-area-inset-top) + 158px);display:flex;flex-direction:column;align-items:flex-start;gap:6px;pointer-events:none;z-index:7}
#rummy .rm-bub{background:#fffdf8;color:#2b2420;padding:8px 12px;border-radius:16px 16px 16px 5px;font-size:14px;font-weight:600;box-shadow:0 6px 16px #0005;max-width:80%;animation:bubIn .25s ease,bubOut .4s ease 3.4s forwards}
#rummy .rm-bub b{color:#7b61ff;margin-right:6px}
@keyframes bubIn{from{transform:translateY(-8px);opacity:0}}@keyframes bubOut{to{opacity:0;transform:translateY(-6px)}}
#rummy .rm-float{position:absolute;font-size:44px;pointer-events:none;z-index:9;animation:floatUp 1.8s ease-out forwards}
@keyframes floatUp{0%{transform:translateY(0) scale(.6);opacity:0}15%{opacity:1;transform:translateY(-20px) scale(1.15)}100%{transform:translateY(-260px) scale(1);opacity:0}}
#rummy .rm-oprack{display:flex;flex-wrap:wrap;gap:3px;justify-content:center;align-items:center;padding:2px 14px 10px;min-height:30px}
#rummy .rb{width:18px;height:25px;border-radius:4px;background:linear-gradient(135deg,#8f7bff,#c9a2ff);box-shadow:0 2px 0 #5b48c2,0 3px 5px #0004;position:relative;flex:none}
#rummy .rb::after{content:"♥";color:#ffffffaa;font-size:10px;position:absolute;inset:0;display:grid;place-items:center}
#rummy .rb.in{animation:rbIn .5s ease}
@keyframes rbIn{0%{transform:translateY(-14px) scale(.6);opacity:0}100%{transform:none;opacity:1}}
#rummy .rb-diff{font-size:12px;font-weight:800;margin-left:6px;padding:2px 8px;border-radius:999px;animation:rbFade 2.4s ease forwards}
#rummy .rb-diff.down{background:#ffd43b;color:#3b2f00}#rummy .rb-diff.up{background:#ffffff33}
@keyframes rbFade{0%,70%{opacity:1}100%{opacity:0}}
#rummy .rm-card .left{display:flex;flex-wrap:wrap;gap:3px;justify-content:center;margin:6px 0 2px}
#rummy .rm-card .left .rt{width:24px;height:32px;font-size:14px}
#rummy .rm-card .lab{font-size:12px;font-weight:700;opacity:.7;margin-top:8px}
#rummy .rm-bar{margin:0 12px;padding:9px 12px;border-radius:12px;background:#0003;font-size:13px;font-weight:700;display:flex;gap:8px;align-items:center}
#rummy .rm-bar.mine{background:#ffd43b;color:#3b2f00}
#rummy .rm-bar span{margin-left:auto;font-weight:600;opacity:.85}
#rummy .rm-table{flex:1;overflow:auto;padding:10px 12px;display:flex;flex-wrap:wrap;align-content:flex-start;gap:8px}
#rummy .rset{display:flex;gap:2px;padding:5px;border-radius:10px;background:#ffffff18;border:2px solid transparent;align-items:center}
#rummy .rset.bad{border-color:#ff6b6b;background:#ff6b6b26}
#rummy .rset.fresh{border-color:#ffd43b88}
#rummy .rnew{min-width:64px;min-height:46px;border-radius:10px;border:2px dashed #ffffff66;background:none;color:#fff;font-size:12px;font-weight:700;padding:0 10px}
#rummy .radd{width:26px;height:38px;border-radius:7px;border:2px dashed #ffffff88;background:none;color:#fff;font-size:16px;font-weight:800;padding:0}
#rummy .rt{width:28px;height:38px;border-radius:6px;background:linear-gradient(#fffdf5,#efe6cf);border:0;box-shadow:0 2px 0 #b9ad8f,0 3px 6px #0004;font:800 17px Inter,sans-serif;display:grid;place-items:center;position:relative;padding:0;flex:none}
#rummy .rt.j{font-size:18px;background:linear-gradient(#fff7fb,#ffd9ea)}
#rummy .rt.sel{transform:translateY(-6px);box-shadow:0 0 0 3px #ffd43b,0 6px 10px #0006}
#rummy .rt.nw::after{content:"";position:absolute;top:3px;right:3px;width:5px;height:5px;border-radius:50%;background:#2f9e44}
#rummy .rm-rack{background:linear-gradient(#8a5a2b,#6b4220);padding:10px 10px 8px;box-shadow:0 -4px 14px #0005}
#rummy .rm-hand{display:flex;flex-wrap:wrap;gap:4px;min-height:84px;max-height:130px;overflow:auto;align-content:flex-start}
#rummy .rm-hand .rt{width:31px;height:42px}
#rummy .rm-btns{display:flex;gap:6px;margin-top:8px}
#rummy .rm-btns button{flex:1;height:44px;border-radius:12px;border:0;font-weight:800;font-size:13px;background:#fff3;color:#fff}
#rummy .rm-btns .go{flex:1.6;background:#ffd43b;color:#3b2f00}
#rummy .rm-btns button:disabled{opacity:.4}
#rummy .rm-msg{position:absolute;left:50%;top:52%;transform:translateX(-50%);background:#000c;padding:10px 14px;border-radius:12px;font-size:13px;font-weight:700;opacity:0;transition:.25s;pointer-events:none;max-width:86%;text-align:center;z-index:5}
#rummy .rm-msg.on{opacity:1}
#rummy .rm-end{position:absolute;inset:0;background:#000a;display:flex;align-items:center;justify-content:center;z-index:6}
#rummy .rm-card{background:#fff;color:#1f2a24;border-radius:24px;padding:24px 20px;width:min(320px,88%);text-align:center}
#rummy .rm-card h2{margin:0 0 6px}#rummy .rm-card > button{display:block;width:100%;border:0;border-radius:14px;padding:13px;font-weight:800;margin-top:10px;background:#2f6f5a;color:#fff}
#rummy .rm-card > .sub{background:#e9f2ee;color:#1f2a24}
#rummy .rm-empty{opacity:.7;font-size:13px;margin:auto;text-align:center;line-height:1.6}`;
    document.head.appendChild(st);
  }

  function tileHTML(id, extra) {
    if (isJ(id)) return `<button class="rt j ${extra || ""}" data-t="${id}" aria-label="조커">☺</button>`;
    return `<button class="rt ${extra || ""}" data-t="${id}" style="color:${COLORS[tc(id)]}" aria-label="${CNAME[tc(id)]} ${tn(id)}">${tn(id)}</button>`;
  }
  function toast(m) { const el = $(".rm-msg"); el.textContent = m; el.classList.add("on"); clearTimeout(msgT); msgT = setTimeout(() => el.classList.remove("on"), 2300); }

  function render() {
    if (!root || !G) return;
    const mine = myTurn(), op = other(G, me), hand = (W.hands[me] || []);
    const h0 = before.hands[me], tbl0 = new Set(before.table.flat());
    const oldKeys = new Set(before.table.map(key));
    const sorted = [...hand].sort(sortMode === "num" ? (a, b) => (isJ(a) - isJ(b)) || (tn(a) - tn(b)) || (tc(a) - tc(b)) : (a, b) => (isJ(a) - isJ(b)) || (tc(a) - tc(b)) || (tn(a) - tn(b)));
    const played = h0.filter(id => !hand.includes(id)).length;
    const status = G.status === "done" ? "게임이 끝났어요" : mine ? "내 차례예요!" : `${nm(op)}님 차례예요`;
    const hint = mine && !G.melded[me] ? `첫 등록 ${meldPoints(before, W, me)}/${MELD}점` : mine && played ? `이번 턴 ${played}장 냄` : "";
    const last = (G.log || []).slice(-1)[0];
    const lastTxt = last && last.by !== me ? (last.t === "play" ? `${nm(last.by)}님이 ${last.n}장 냈어요` : last.t === "draw" ? `${nm(last.by)}님이 한 장 가져갔어요` : `${nm(last.by)}님이 넘겼어요`) : "";
    main.innerHTML = `
      <div class="rm-top"><button class="rm-x" aria-label="닫기">✕</button>
        <div class="rm-op"><b>${esc(nm(op))} · 손패 ${(G.hands[op] || []).length}장</b><small>${G.melded[op] ? "등록 완료" : "아직 등록 전"}${lastTxt ? " · " + esc(lastTxt) : ""}</small></div>
        ${opts.chat ? `<button class="rm-chatb" data-chat aria-label="채팅">💬${unread() ? `<i>${unread()}</i>` : ""}</button>` : ""}
        <div class="rm-pool">더미<b>${G.pool.length}</b></div></div>
      ${opRack(op)}
      <div class="rm-bar ${mine ? "mine" : ""}">${status}<span>${hint}</span></div>
      <div class="rm-table">${W.table.map((s, i) => { const inf = setInfo(s), fresh = !oldKeys.has(key(s)); return `<div class="rset ${inf.ok ? "" : "bad"} ${fresh && mine ? "fresh" : ""}" data-set="${i}">${inf.order.map(id => tileHTML(id, (sel.has(id) ? "sel " : "") + (!tbl0.has(id) && mine ? "nw" : ""))).join("")}${mine && sel.size ? `<button class="radd" data-add="${i}" aria-label="이 세트에 넣기">+</button>` : ""}</div>`; }).join("")}
        ${mine && sel.size ? `<button class="rnew" data-new>＋ 새 세트</button>` : ""}
        ${!W.table.length && !(mine && sel.size) ? `<div class="rm-empty">${mine ? "손패에서 타일을 골라 세트를 만들어 보세요<br>같은 숫자 다른 색 3~4장 · 같은 색 연속 숫자 3장 이상" : "바닥이 비어 있어요"}</div>` : ""}
      </div>
      <div class="rm-rack"><div class="rm-hand">${sorted.map(id => tileHTML(id, sel.has(id) ? "sel" : "")).join("")}</div>
        <div class="rm-btns">
          <button data-sort>${sortMode === "num" ? "색깔순" : "숫자순"}</button>
          <button data-back ${mine && sel.size && [...sel].every(id => h0.includes(id) && !hand.includes(id)) ? "" : "disabled"}>손으로</button>
          <button data-reset ${mine && (played || W.table.length !== before.table.length || JSON.stringify(W.table) !== JSON.stringify(before.table)) ? "" : "disabled"}>되돌리기</button>
          <button class="go" data-go ${mine ? "" : "disabled"}>${played ? "턴 완료" : G.pool.length ? "한 장 가져오기" : "넘기기"}</button>
        </div></div>
      <div class="rm-msg"></div>
      ${G.status === "done" ? endHTML() : ""}`;
    wire();
  }
  function opRack(op) {
    const n = (G.hands[op] || []).length;
    if (opCount !== null && n !== opCount) opDiff = n - opCount;
    const grown = opDiff > 0 ? opDiff : 0;
    const backs = Array.from({ length: n }, (_, i) => `<span class="rb ${i >= n - grown ? "in" : ""}"></span>`).join("");
    const diff = opDiff ? `<span class="rb-diff ${opDiff < 0 ? "down" : "up"}">${opDiff < 0 ? `${-opDiff}장 냈어요` : `+${opDiff}장`}</span>` : "";
    opCount = n; opDiff = 0;
    return `<div class="rm-oprack" aria-label="상대 손패 ${n}장">${backs || `<span style="font-size:12px;opacity:.8">손패를 다 냈어요!</span>`}${diff}</div>`;
  }
  function esc(s) { return String(s ?? "").replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c])); }
  function endHTML() {
    const op = other(G, me), win = G.winner === me, draw = G.winner === "draw";
    return `<div class="rm-end"><div class="rm-card"><div style="font-size:46px">${draw ? "🤝" : win ? "🏆" : "🥲"}</div><h2>${draw ? "무승부!" : win ? "이겼어요!" : `${esc(nm(op))}님 승리!`}</h2>
      <div style="font-size:14px;opacity:.8">남은 손패 · 나 ${handSum(G.hands[me])}점 / ${esc(nm(op))} ${handSum(G.hands[op])}점</div>
      ${(G.hands[op] || []).length ? `<div class="lab">${esc(nm(op))}님이 들고 있던 타일</div><div class="left">${sortLoose(G.hands[op]).map(id => tileHTML(id)).join("")}</div>` : ""}
      ${(G.hands[me] || []).length ? `<div class="lab">내가 들고 있던 타일</div><div class="left">${sortLoose(G.hands[me]).map(id => tileHTML(id)).join("")}</div>` : ""}
      ${opts.onRematch ? `<button data-rematch>한 판 더</button>` : ""}<button class="sub" data-close>닫기</button></div></div>`;
  }

  function wire() {
    $(".rm-x").onclick = () => api.close();
    const cb = root.querySelector("[data-chat]"); if (cb) cb.onclick = () => toggleChat(true);
    const c = root.querySelector("[data-close]"); if (c) c.onclick = () => api.close();
    const rm = root.querySelector("[data-rematch]"); if (rm) rm.onclick = () => opts.onRematch && opts.onRematch();
    root.querySelectorAll(".rt[data-t]").forEach(b => b.onclick = e => {
      e.stopPropagation(); if (!myTurn()) return;
      const id = +b.dataset.t, onTable = W.table.some(s => s.includes(id));
      if (onTable && !G.melded[me] && !before.hands[me].includes(id)) return toast("첫 등록 전에는 바닥 타일을 옮길 수 없어요");
      sel.has(id) ? sel.delete(id) : sel.add(id); render();
    });
    root.querySelectorAll("[data-add]").forEach(b => b.onclick = e => { e.stopPropagation(); moveTo(+b.dataset.add); });
    root.querySelectorAll(".rset").forEach(b => b.onclick = () => { if (sel.size && myTurn()) moveTo(+b.dataset.set); });
    const nw = root.querySelector("[data-new]"); if (nw) nw.onclick = () => moveTo(-1);
    $("[data-sort]").onclick = () => { sortMode = sortMode === "num" ? "color" : "num"; try { localStorage.setItem("wr_rm_sort", sortMode); } catch { } render(); };
    $("[data-back]").onclick = () => { pull(); W.hands[me].push(...sel); sel.clear(); clean(); render(); };
    $("[data-reset]").onclick = () => { W = clone(before); sel.clear(); render(); };
    $("[data-go]").onclick = () => commit();
  }
  function pull() { const ids = [...sel]; W.hands[me] = W.hands[me].filter(i => !sel.has(i)); W.table = W.table.map(s => s.filter(i => !sel.has(i))); return ids; }
  function clean() { W.table = W.table.filter(s => s.length); }
  function moveTo(idx) {
    const ids = [...sel];
    pull(); // pull()이 세트 배열을 새로 만들므로 대상은 그 뒤에 다시 찾기
    const target = idx >= 0 ? W.table[idx] : null;
    if (target) target.push(...ids); else W.table.push(ids);
    const all = [...W.hands[me], ...W.table.flat()], want = [...before.hands[me], ...before.table.flat()];
    if (all.length !== want.length) { W = clone(before); sel.clear(); render(); return toast("문제가 생겨 이번 턴을 처음 상태로 되돌렸어요"); }
    clean(); sel.clear(); render();
  }
  function commit() {
    if (!myTurn()) return;
    const played = before.hands[me].filter(id => !W.hands[me].includes(id));
    if (!played.length) {
      if (JSON.stringify(W.table) !== JSON.stringify(before.table)) return toast("바닥만 바꾸고 낼 수는 없어요. 되돌리기를 눌러주세요");
      const g = drawTurn(clone(G), me); push(g, g.pool.length < G.pool.length ? "한 장 가져왔어요" : "넘겼어요"); return;
    }
    const v = validateTurn(before, W, me);
    if (!v.ok) return toast(v.msg);
    const g = clone(G); g.table = W.table.map(s => setInfo(s).order); g.hands[me] = W.hands[me];
    push(finishTurn(g, me, v.played), "턴 완료!");
  }
  function push(g, m) {
    G = g; before = clone(g); W = clone(g); sel.clear(); render(); if (m) toast(m);
    try { opts.save && opts.save(clone(g)); } catch (e) { console.warn(e); }
    try { navigator.vibrate && navigator.vibrate(15); } catch { }
    scheduleBot();
  }
  function scheduleBot() {
    clearTimeout(botTimer);
    if (G && G.status === "playing" && G.turn === "bot") botTimer = setTimeout(() => { if (!api.isOpen() || G.turn !== "bot") return; const g = botMove(clone(G), "bot"); G = g; before = clone(g); W = clone(g); sel.clear(); render(); try { opts.save && opts.save(clone(g)); } catch { } }, 1100);
  }

  const api = {
    open(o) {
      opts = o || {}; me = opts.me; css();
      try { sortMode = localStorage.getItem("wr_rm_sort") || "color"; } catch { }
      if (!root) {
        root = document.createElement("div"); root.id = "rummy"; document.body.appendChild(root);
        root.innerHTML = `<div id="rmMain" style="display:contents"></div><div class="rm-bubbles"></div>
          <div class="rm-chatp" aria-label="채팅"><div class="rc-head">💬 채팅<button data-cclose aria-label="채팅 닫기">✕</button></div><div class="rc-list"></div>
          <div class="rc-quick">${QUICK_E.map(e => `<button class="e" data-q="${e}">${e}</button>`).join("")}${QUICK_T.map(t => `<button data-q="${t}">${t}</button>`).join("")}</div>
          <form class="rc-in"><input maxlength="200" placeholder="메시지 보내기" enterkeyhint="send"><button>전송</button></form></div>`;
        main = root.querySelector("#rmMain");
        root.querySelector("[data-cclose]").onclick = () => toggleChat(false);
        root.querySelectorAll("[data-q]").forEach(b => b.onclick = () => sendChat(b.dataset.q));
        root.querySelector(".rc-in").onsubmit = e => { e.preventDefault(); const inp = e.target.querySelector("input"); const v = inp.value.trim(); if (!v) return; inp.value = ""; sendChat(v); };
      }
      root.style.display = "flex";
      opCount = null; chatOpen = false; chatKnown = null; G = clone(opts.game);
      try { chatSeen = +localStorage.getItem("wr_rmchat_seen_" + opts.game.id) || 0; } catch { chatSeen = 0; }
      root.querySelector(".rm-chatp").classList.remove("on"); root.querySelector(".rm-chatp").style.display = opts.chat ? "" : "none";
      before = clone(G); W = clone(G); sel.clear(); render(); scheduleBot();
    },
    update(g) {
      if (!api.isOpen() || !g) return;
      const changed = !G || g.turnNo !== G.turnNo || g.status !== G.status || g.id !== G.id;
      if (!changed) return;
      const becameMine = g.turn === me && G && G.turn !== me && g.status === "playing";
      G = clone(g); before = clone(g); W = clone(g); sel.clear(); render();
      if (becameMine) { toast("내 차례예요!"); try { navigator.vibrate && navigator.vibrate([30, 60, 30]); } catch { } }
    },
    chatUpdate() {
      if (!api.isOpen() || !opts.chat) return;
      const msgs = chatMsgs(), ids = new Set(msgs.map(m => m.id));
      if (chatKnown) {
        for (const m of msgs) if (!chatKnown.has(m.id) && !m.mine) {
          if (isEmo(m.text)) floatEmo(m.text, false);
          if (!chatOpen) bubble(m);
          try { navigator.vibrate && navigator.vibrate(20); } catch { }
        }
      }
      chatKnown = ids;
      if (chatOpen) { renderChat(); markSeen(); }
      const b = root.querySelector("[data-chat]"); if (b) { const n = unread(); b.innerHTML = "💬" + (n ? `<i>${n}</i>` : ""); }
    },
    close(fromPop) {
      if (!root) return; clearTimeout(botTimer); root.style.display = "none";
      if (opts.onClose) try { opts.onClose(!!fromPop); } catch { }
    },
    isOpen() { return !!root && root.style.display !== "none"; },
    current() { return G; },
    logic: { setInfo, newGame, validateTurn, finishTurn, drawTurn, botMove, findSets, handSum, tn, tc, isJ, meldPoints },
    _sel(ids) { sel = new Set(ids); render(); }, _move(i) { moveTo(i); }, _commit() { commit(); }, _work() { return W; },
  };
  window.WooriRummy = api;
})();

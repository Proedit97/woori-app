// 우리기록 · 인생 로드 (룰렛을 돌려 출발부터 은퇴까지 가는 2인 커플 보드게임)
// window.WooriLife.open({ game, me, names, save(game), onClose(fromPop), onRematch })  · update(game) · close()
(function () {
  "use strict";
  // ---------- 카드 ----------
  const JOBS_UNI = [
    { e: "👩‍💻", n: "개발자", s: 220 }, { e: "🩺", n: "의사", s: 280 }, { e: "⚖️", n: "변호사", s: 260 },
    { e: "🎨", n: "디자이너", s: 180 }, { e: "🍎", n: "선생님", s: 160 }, { e: "🔬", n: "연구원", s: 200 },
  ];
  const JOBS_GEN = [
    { e: "👨‍🍳", n: "요리사", s: 150 }, { e: "☕", n: "바리스타", s: 110 }, { e: "📹", n: "크리에이터", s: 0, rnd: true },
    { e: "🏅", n: "운동선수", s: 170 }, { e: "💇", n: "헤어디자이너", s: 140 }, { e: "🏛️", n: "공무원", s: 150 },
  ];
  const HOUSES = [
    { e: "🏢", n: "원룸 오피스텔", p: 1500, v: 1800 }, { e: "🏙️", n: "신축 아파트", p: 4500, v: 6000 },
    { e: "🏯", n: "한옥", p: 3500, v: 4800 }, { e: "🏡", n: "전원주택", p: 3000, v: 3600 },
    { e: "🏖️", n: "바닷가 빌라", p: 5000, v: 7000 }, { e: "🌇", n: "펜트하우스", p: 8000, v: 10500 },
  ];
  const DECK = [
    { e: "🎁", t: "연말 보너스", m: 150 }, { e: "👛", t: "주운 지갑 돌려주고 사례금", m: 30, h: 1 }, { e: "📈", t: "주식 대박!", m: 300 },
    { e: "📉", t: "주식 쪽박…", m: -200 }, { e: "🚗", t: "접촉사고 수리비", m: -120 }, { e: "🎟️", t: "경품 당첨! 커플 여행권", h: 2 },
    { e: "📦", t: "중고거래 대박", m: 80 }, { e: "🛍️", t: "충동구매", m: -70 }, { e: "🧾", t: "세금 환급", m: 100 },
    { e: "💌", t: "친구 결혼식 축의금", m: -30 }, { e: "💻", t: "부업 수입", m: 120 }, { e: "💐", t: "상대에게 꽃다발 선물", m: -5, h: 1 },
    { e: "🎊", t: "깜짝 이벤트로 상대 감동", h: 2 }, { e: "🧧", t: "명절 용돈", m: 50 }, { e: "🔧", t: "보일러 고장 수리", m: -150 },
  ];
  const MISSIONS = [
    "지금 상대에게 칭찬 3개 해주기", "처음 만난 날 기억나는 것 하나씩 말하기", "상대가 제일 좋아하는 음식 맞히기",
    "서로 사진 한 장 찍어주기 📸", "다음 데이트 장소 하나 정하기", "요즘 고마웠던 일 하나 말하기", "10초 동안 눈 마주치기 👀",
    "새 애칭 하나 지어주기", "서로 어깨 안마 30초", "우리 커플 노래 한 소절 부르기 🎤", "상대 장점 3가지 말하기", "다음에 같이 먹고 싶은 메뉴 정하기",
  ];
  // ---------- 보드 ----------
  // k: pay(월급날) money mission rand stop-* gamble
  const T = (e, l, o) => ({ e, l, ...(o || {}) });
  const SECTIONS = [
    { line: [T("🚩", "출발!", { k: "start", d: "둘의 인생이 시작돼요. 시작 자금 300만 원" })] },
    {
      fork: "진로를 골라요", a: { n: "🎓 대학 가기", d: "등록금은 들지만 월급이 높은 직업", t: [
        T("💸", "등록금", { k: "money", m: -400 }), T("💞", "커플 미션", { k: "mission" }), T("🏆", "장학금", { k: "money", m: 200 }),
        T("🎤", "MT 노래자랑 1등", { k: "money", h: 1 }), T("🎲", "랜덤 카드", { k: "rand" }), T("🎓", "졸업 & 취업", { k: "career", uni: true, stop: true, d: "대학 직업 카드 2장 중 하나를 골라요" })] },
      b: { n: "💼 바로 취업", d: "빨리 돈을 벌기 시작해요", t: [
        T("💼", "첫 출근!", { k: "career", stop: true, d: "직업 카드 2장 중 하나를 골라요" }), T("💰", "월급날", { k: "pay" }), T("🎁", "부모님 첫 월급 선물", { k: "money", m: -50, h: 1 }),
        T("🎲", "랜덤 카드", { k: "rand" }), T("💞", "커플 미션", { k: "mission" }), T("💰", "월급날", { k: "pay" })] },
    },
    { line: [
      T("💰", "월급날", { k: "pay" }), T("☕", "상대에게 커피 쏘기", { k: "money", m: -2, tr: 2, d: "상대가 2만 원을 받아요" }), T("🎲", "랜덤 카드", { k: "rand" }),
      T("📱", "휴대폰 액정 박살", { k: "money", m: -30 }), T("💞", "커플 미션", { k: "mission" }), T("💰", "월급날", { k: "pay" }),
      T("✈️", "첫 해외여행", { k: "money", m: -150, h: 2 }), T("🎲", "랜덤 카드", { k: "rand" }),
      T("💒", "우리 결혼식!", { k: "wedding", stop: true, d: "하객 축의금 +300만 원, ❤️+3" }),
      T("🛋️", "신혼집 인테리어", { k: "money", m: -100 }), T("💰", "월급날", { k: "pay" }), T("🐶", "반려동물 입양", { k: "money", m: -80, h: 2 }),
      T("💞", "커플 미션", { k: "mission" }), T("🎲", "랜덤 카드", { k: "rand" })] },
    {
      fork: "어떻게 살아볼까요?", a: { n: "🏢 안정 루트", d: "꾸준하고 안전하게", t: [
        T("💰", "월급날", { k: "pay" }), T("📈", "승진! 월급 +30만", { k: "raise", r: 30 }), T("🎲", "랜덤 카드", { k: "rand" }),
        T("🏦", "적금 만기", { k: "money", m: 200 }), T("💞", "커플 미션", { k: "mission" }), T("💰", "월급날", { k: "pay" })] },
      b: { n: "🚀 도전 루트", d: "크게 벌거나 크게 잃거나", t: [
        T("🚀", "창업 도전!", { k: "gamble", d: "룰렛 짝수면 +800만, 홀수면 -400만", win: n => n % 2 === 0, mw: 800, ml: -400 }), T("🎲", "랜덤 카드", { k: "rand" }),
        T("📊", "사업 확장", { k: "gamble", d: "룰렛 7 이상이면 +1000만, 아니면 -300만", win: n => n >= 7, mw: 1000, ml: -300 }),
        T("💣", "세금 폭탄", { k: "money", m: -250 }), T("🤝", "대박 계약", { k: "money", m: 600 }), T("💰", "월급날", { k: "pay" })] },
    },
    { line: [
      T("🏠", "내 집 마련", { k: "house", stop: true, d: "집 카드 3장 중 하나를 사거나 전세로 지내요" }), T("💰", "월급날", { k: "pay" }),
      T("👶", "아기 탄생!", { k: "baby", m: -100, h: 3 }), T("🎲", "랜덤 카드", { k: "rand" }), T("🚙", "차 바꾸기", { k: "money", m: -300 }),
      T("💞", "커플 미션", { k: "mission" }), T("💰", "월급날", { k: "pay" }), T("🎂", "상대 생일 파티 열어주기", { k: "money", m: -30, h: 1, th: 1, d: "상대도 ❤️+1" }),
      T("👶", "아기 탄생!", { k: "baby", m: -100, h: 3 }), T("🎲", "랜덤 카드", { k: "rand" }), T("🏥", "건강검진", { k: "money", m: -50 }), T("💰", "월급날", { k: "pay" })] },
    { line: [
      T("📚", "아이 학원비", { k: "tuition", d: "아이 1명당 -50만 원" }), T("🎲", "랜덤 카드", { k: "rand" }), T("🌍", "세계 일주", { k: "money", m: -500, h: 4 }),
      T("💞", "커플 미션", { k: "mission" }), T("💰", "월급날", { k: "pay" }), T("🎰", "복권 긁기", { k: "gamble", d: "룰렛 10이 나오면 +3000만!", win: n => n === 10, mw: 3000, ml: 0 }),
      T("🎁", "결혼기념일 선물 교환", { k: "money", m: -50, h: 2 }), T("🎲", "랜덤 카드", { k: "rand" }), T("💰", "월급날", { k: "pay" }),
      T("🏖️", "은퇴!", { k: "retire", stop: true, d: "먼저 은퇴하면 +200만 원 보너스" })] },
  ];
  // 노드 만들기
  const NODES = {}, ROWS = [];
  (function build() {
    let prevEnds = [], n = 0;
    const link = (ids, to) => ids.forEach(i => NODES[i].next.push(to));
    SECTIONS.forEach((sec, si) => {
      if (sec.line) {
        sec.line.forEach((t, i) => { const id = "n" + (n++); NODES[id] = { ...t, id, next: [] }; link(prevEnds, id); prevEnds = [id]; ROWS.push([id]); });
      } else {
        const ida = [], idb = [];
        sec.a.t.forEach((t, i) => { const id = "n" + (n++); NODES[id] = { ...t, id, next: [], br: "a", sec: si }; ida.push(id); });
        sec.b.t.forEach((t, i) => { const id = "n" + (n++); NODES[id] = { ...t, id, next: [], br: "b", sec: si }; idb.push(id); });
        prevEnds.forEach(p => { NODES[p].next.push(ida[0], idb[0]); NODES[p].fork = si; });
        for (let i = 1; i < ida.length; i++) NODES[ida[i - 1]].next.push(ida[i]);
        for (let i = 1; i < idb.length; i++) NODES[idb[i - 1]].next.push(idb[i]);
        ROWS.push({ fork: si, label: sec.fork, a: sec.a, b: sec.b });
        for (let i = 0; i < Math.max(ida.length, idb.length); i++) ROWS.push([ida[i], idb[i]]);
        prevEnds = [ida[ida.length - 1], idb[idb.length - 1]];
      }
    });
  })();
  const START = "n0";

  // ---------- 규칙 ----------
  const rnd = (rng, n) => Math.floor(rng() * n);
  const spin = rng => 1 + rnd(rng, 10);
  function newGame(players) {
    const g = { type: "life", status: "playing", players, turn: players[Math.floor(Math.random() * 2)], turnNo: 1, pos: {}, money: {}, hearts: {}, kids: {}, job: {}, house: {}, raise: {}, retired: {}, uni: {}, log: [] };
    players.forEach(p => { g.pos[p] = START; g.money[p] = 300; g.hearts[p] = 0; g.kids[p] = 0; g.job[p] = null; g.house[p] = null; g.raise[p] = 0; g.retired[p] = 0; g.uni[p] = false; });
    return g;
  }
  const other = (g, me) => g.players.find(p => p !== me);
  const salary = (g, me, rng) => { const j = g.job[me]; if (!j) return 0; return (j.rnd ? 50 + rnd(rng, 7) * 50 : j.s) + (g.raise[me] || 0); };
  function addLog(g, me, t) { g.log = [...(g.log || []).slice(-29), { by: me, t, at: Date.now() }]; }
  function payday(g, me, rng) { const s = salary(g, me, rng); g.money[me] += s; return s; }
  // 도착 칸 효과 → { card:{e,t,d,m,h}, need:{type,options}|null }
  function land(g, me, id, rng) {
    const nd = NODES[id], op = other(g, me), card = { e: nd.e, t: nd.l, d: nd.d || "", m: 0, h: 0 };
    const gain = (m, h) => { if (m) { g.money[me] += m; card.m += m; } if (h) { g.hearts[me] += h; card.h += h; } };
    switch (nd.k) {
      case "pay": { const s = payday(g, me, rng); card.m = s; card.d = g.job[me] ? `${g.job[me].e} ${g.job[me].n} 월급` : "아직 직업이 없어요"; break; }
      case "money": gain(nd.m || 0, nd.h || 0); if (nd.tr) g.money[op] += nd.tr; if (nd.th) g.hearts[op] += nd.th; break;
      case "mission": { card.d = MISSIONS[rnd(rng, MISSIONS.length)]; card.mission = true; gain(0, 1); break; }
      case "rand": { const c = DECK[rnd(rng, DECK.length)]; card.e = c.e; card.t = c.t; card.d = "🎲 랜덤 카드"; gain(c.m || 0, c.h || 0); break; }
      case "raise": g.raise[me] += nd.r; card.d = `이제 월급날마다 +${nd.r}만 원 더 받아요`; break;
      case "gamble": { const n = spin(rng), w = nd.win(n); card.spin = n; card.d = `룰렛 ${n}! ` + (w ? "성공 🎉" : "실패 😢"); gain(w ? nd.mw : nd.ml, 0); break; }
      case "wedding": gain(300, 3); break;
      case "baby": gain(nd.m, nd.h); g.kids[me]++; card.d = `아이 ${g.kids[me]}명`; break;
      case "tuition": { const m = -50 * (g.kids[me] || 0); gain(m, 0); card.d = g.kids[me] ? `아이 ${g.kids[me]}명 × 50만` : "아이가 없어서 패스!"; break; }
      case "career": { const pool = nd.uni ? JOBS_UNI : JOBS_GEN, a = rnd(rng, pool.length); let b = rnd(rng, pool.length - 1); if (b >= a) b++; g.uni[me] = !!nd.uni; return { card, need: { type: "career", options: [pool[a], pool[b]] } }; }
      case "house": { const idx = []; while (idx.length < 3) { const i = rnd(rng, HOUSES.length); if (!idx.includes(i)) idx.push(i); } return { card, need: { type: "house", options: idx.map(i => HOUSES[i]) } }; }
      case "retire": { const first = !g.players.some(p => g.retired[p]); if (first) gain(200, 0); g.retired[me] = Date.now(); card.d = first ? "1등으로 은퇴! +200만 원" : "은퇴 완료!"; break; }
    }
    return { card, need: null };
  }
  function chooseCareer(g, me, job) { g.job[me] = { e: job.e, n: job.n, s: job.s, rnd: !!job.rnd }; }
  function chooseHouse(g, me, h) { if (!h) return; g.house[me] = { e: h.e, n: h.n, p: h.p, v: h.v }; g.money[me] -= h.p; }
  function score(g, p) {
    const debt = g.money[p] < 0 ? Math.round(g.money[p] * 0.25) : 0; // 빚은 25% 이자
    const house = g.house[p] ? g.house[p].v : 0, heart = g.hearts[p] * 30;
    return { cash: g.money[p], debt, house, heart, total: g.money[p] + debt + house + heart };
  }
  function endTurn(g, me) {
    const op = other(g, me);
    if (g.players.every(p => g.retired[p])) {
      g.status = "done"; const a = score(g, g.players[0]).total, b = score(g, g.players[1]).total;
      g.winner = a === b ? "draw" : a > b ? g.players[0] : g.players[1]; g.final = { [g.players[0]]: a, [g.players[1]]: b }; g.ended = Date.now();
    } else g.turn = g.retired[op] ? me : op;
    g.turnNo++;
    return g;
  }
  // 봇/시뮬레이션용: 한 턴을 한 번에 진행
  function autoTurn(g, me, rng, choose) {
    rng = rng || Math.random; choose = choose || ((type, opts) => opts[rnd(rng, opts.length)]);
    const n = spin(rng); let pos = g.pos[me], passed = 0;
    for (let s = 0; s < n; s++) {
      const nx = NODES[pos].next; if (!nx.length) break;
      pos = nx.length > 1 ? choose("fork", nx) : nx[0];
      if (NODES[pos].k === "pay" && s < n - 1) passed += payday(g, me, rng);
      if (NODES[pos].stop) break;
    }
    g.pos[me] = pos;
    const r = land(g, me, pos, rng);
    if (r.need) { if (r.need.type === "career") chooseCareer(g, me, choose("career", r.need.options)); else chooseHouse(g, me, choose("house", [...r.need.options, null])); }
    addLog(g, me, `🎲 ${n} → ${NODES[pos].e} ${NODES[pos].l}`);
    return endTurn(g, me);
  }

  // ---------- 화면 ----------
  let main = null, root, opts = {}, G = null, me = null, busy = false, botT = 0, seenLog = 0, msgT = 0;
  const $ = s => root.querySelector(s);
  const clone = o => JSON.parse(JSON.stringify(o));
  const esc = s => String(s ?? "").replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
  const nm = id => (opts.names && opts.names[id]) || (id === "bot" ? "연습 상대" : "상대");
  const won = m => (m < 0 ? "-" : "") + Math.abs(Math.round(m)).toLocaleString("ko-KR") + "만";
  const COL = { me: "#ff6b9a", op: "#4c8dff" };
  const myTurn = () => G && G.status === "playing" && G.turn === me && !busy;

  function css() {
    if (document.getElementById("life-css")) return;
    const st = document.createElement("style"); st.id = "life-css";
    st.textContent = `
#life{position:fixed;inset:0;z-index:70;background:linear-gradient(180deg,#fff3d6,#ffe1ec);display:flex;flex-direction:column;color:#3a2a2f;font-family:Inter,"Noto Sans KR",sans-serif;user-select:none;-webkit-user-select:none;padding-top:env(safe-area-inset-top);padding-bottom:env(safe-area-inset-bottom)}
#life .lf-top{display:flex;gap:8px;align-items:stretch;padding:10px 10px 6px}
#life .lf-x{width:36px;border-radius:12px;background:#ffffffaa;border:0;font-size:16px;color:#3a2a2f;flex:none}
#life .lf-p{flex:1;background:#ffffffcc;border-radius:14px;padding:7px 10px;border:2px solid transparent;min-width:0}
#life .lf-p.turn{border-color:var(--c);box-shadow:0 4px 14px #0001}
#life .lf-p b{font-size:13px;display:flex;align-items:center;gap:5px}#life .lf-p b i{width:10px;height:10px;border-radius:50%;background:var(--c);flex:none}
#life .lf-p .m{font:800 17px Inter,sans-serif;margin-top:2px}#life .lf-p small{font-size:11px;opacity:.75;display:block;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
#life .lf-board{flex:1;overflow:auto;padding:8px 14px 120px;position:relative}
#life .lf-row{display:flex;gap:8px;justify-content:center;margin-bottom:8px}
#life .lf-row.z1{transform:translateX(-18px)}#life .lf-row.z2{transform:translateX(18px)}
#life .lf-t{position:relative;width:min(220px,74%);min-height:52px;background:#fff;border-radius:14px;box-shadow:0 3px 0 #e9cfa9,0 4px 10px #0001;display:flex;align-items:center;gap:8px;padding:7px 10px;font-size:13px;font-weight:700}
#life .lf-row.two .lf-t{width:calc(50% - 4px)}
#life .lf-t .e{font-size:22px;flex:none}
#life .lf-t.pay{background:#eaffef}#life .lf-t.stop{background:#fff4c2;box-shadow:0 3px 0 #e8c95a,0 4px 10px #0001}
#life .lf-t.mission{background:#ffe9f2}#life .lf-t.gamble{background:#efe9ff}#life .lf-t.rand{background:#eef5ff}
#life .lf-t.br-a{border-left:4px solid #ffb84d}#life .lf-t.br-b{border-left:4px solid #6cc4a1}
#life .lf-fork{text-align:center;font-size:12px;font-weight:800;margin:14px 0 8px;opacity:.85}#life .lf-fork span{display:inline-block;background:#fff8;border-radius:999px;padding:4px 10px;margin:2px}
#life .lf-pawns{position:absolute;right:-6px;top:-8px;display:flex;gap:2px}
#life .lf-pawn{width:26px;height:26px;border-radius:50%;background:var(--c);color:#fff;font-size:14px;display:grid;place-items:center;border:2px solid #fff;box-shadow:0 2px 6px #0004;animation:hop .35s}
@keyframes hop{0%{transform:translateY(-10px)}100%{transform:none}}
#life .lf-bot{position:absolute;left:0;right:0;bottom:0;padding:10px 14px calc(env(safe-area-inset-bottom) + 14px);background:linear-gradient(transparent,#ffe1ec 35%)}
#life .lf-log{font-size:12px;text-align:center;opacity:.8;margin-bottom:8px;min-height:16px}
#life .lf-go{width:100%;height:58px;border:0;border-radius:18px;background:linear-gradient(135deg,#ff7aa8,#ff9f68);color:#fff;font:900 18px "Noto Sans KR",sans-serif;box-shadow:0 8px 20px #ff7aa866}
#life .lf-go:disabled{background:#d9c9cf;box-shadow:none}
#life .lf-ov{position:absolute;inset:0;background:#3a2a2f88;display:flex;align-items:center;justify-content:center;z-index:5;padding:20px}
#life .lf-card{background:#fff;border-radius:24px;padding:22px 18px;width:min(340px,94%);text-align:center;box-shadow:0 20px 50px #0004;animation:pop .3s}
@keyframes pop{0%{transform:scale(.85);opacity:0}100%{transform:none;opacity:1}}
#life .lf-card .big{font-size:54px;line-height:1.1}#life .lf-card h2{margin:6px 0 4px;font-size:20px}#life .lf-card p{margin:4px 0;font-size:14px;opacity:.85;line-height:1.5}
#life .lf-card .amt{font:900 24px Inter,sans-serif;margin:8px 0}#life .lf-card .plus{color:#2b9348}#life .lf-card .minus{color:#e03131}
#life .lf-card button{display:block;width:100%;border:0;border-radius:14px;padding:13px;font-weight:800;font-size:15px;margin-top:9px;background:#ff7aa8;color:#fff}
#life .lf-card button.sub{background:#f3e6ea;color:#3a2a2f}
#life .lf-opts{display:flex;flex-direction:column;gap:8px;margin-top:10px}
#life .lf-opts button{display:flex;align-items:center;gap:10px;text-align:left;background:#fff6f9;color:#3a2a2f;border:2px solid #ffd0e0;margin:0;padding:12px}
#life .lf-opts button .e{font-size:28px}#life .lf-opts button small{display:block;font-weight:600;opacity:.75;font-size:12px}
#life .lf-spin{font:900 96px Inter,sans-serif;color:#ff7aa8;text-shadow:0 6px 0 #ffd0e0}
#life .lf-msg{position:absolute;left:50%;top:84px;transform:translateX(-50%);background:#3a2a2fe6;color:#fff;padding:9px 14px;border-radius:12px;font-size:13px;font-weight:700;opacity:0;transition:.25s;pointer-events:none;z-index:6;max-width:88%;text-align:center}
#life .lf-msg.on{opacity:1}
#life table{width:100%;border-collapse:collapse;font-size:13px;margin-top:8px}#life td{padding:5px 4px;border-bottom:1px solid #f3e6ea}#life td:last-child,#life th:last-child{text-align:right}#life th{font-size:12px;opacity:.7;padding:4px}`;
    document.head.appendChild(st);
  }
  function toast(m) { const el = $(".lf-msg"); if (!el) return; el.textContent = m; el.classList.add("on"); clearTimeout(msgT); msgT = setTimeout(() => el.classList.remove("on"), 2600); }

  function pinfo(p, cls) {
    const j = G.job[p], h = G.house[p];
    return `<div class="lf-p ${G.turn === p && G.status === "playing" ? "turn" : ""}" style="--c:${cls}"><b><i></i>${esc(nm(p))}${G.retired[p] ? " 🏖️" : ""}</b><div class="m">${won(G.money[p])}</div>
      <small>${j ? j.e + " " + j.n : "직업 없음"} · ❤️${G.hearts[p]}${G.kids[p] ? " · 👶" + G.kids[p] : ""}${h ? " · " + h.e : ""}</small></div>`;
  }
  function boardHTML() {
    const op = other(G, me), pawnAt = {};
    [[me, COL.me], [op, COL.op]].forEach(([p, c]) => { (pawnAt[G.pos[p]] = pawnAt[G.pos[p]] || []).push(`<span class="lf-pawn" style="--c:${c}">${p === me ? "🚗" : "🚙"}</span>`); });
    let z = 0;
    return ROWS.map(r => {
      if (!Array.isArray(r)) return `<div class="lf-fork">🔀 ${esc(r.label)}<br><span>${esc(r.a.n)}</span> <span>${esc(r.b.n)}</span></div>`;
      const two = r.length > 1; z = (z + 1) % 3;
      return `<div class="lf-row ${two ? "two" : "z" + z}">${r.map(id => { if (!id) return `<div class="lf-t" style="visibility:hidden"></div>`; const n = NODES[id];
        return `<div class="lf-t ${n.k === "pay" ? "pay" : ""} ${n.stop ? "stop" : ""} ${n.k === "mission" ? "mission" : ""} ${n.k === "gamble" ? "gamble" : ""} ${n.k === "rand" ? "rand" : ""} ${n.br ? "br-" + n.br : ""}" data-n="${id}"><span class="e">${n.e}</span><span>${esc(n.l)}${n.stop ? " 🛑" : ""}</span>${pawnAt[id] ? `<span class="lf-pawns">${pawnAt[id].join("")}</span>` : ""}</div>`; }).join("")}</div>`;
    }).join("");
  }
  function render(scrollTo) {
    if (!root || !G) return;
    const op = other(G, me), last = (G.log || []).slice(-1)[0];
    const sc = $(".lf-board") ? $(".lf-board").scrollTop : 0;
    main.innerHTML = `<div class="lf-top"><button class="lf-x" aria-label="닫기">✕</button>${pinfo(me, COL.me)}${pinfo(op, COL.op)}</div>
      <div class="lf-board">${boardHTML()}</div>
      <div class="lf-bot"><div class="lf-log">${last ? esc(nm(last.by)) + ": " + esc(last.t) : "룰렛을 돌려 인생을 출발해요!"}</div>
        <button class="lf-go" ${myTurn() ? "" : "disabled"}>${G.status === "done" ? "게임 끝" : G.turn === me ? (G.retired[me] ? "은퇴했어요" : "🎡 룰렛 돌리기") : `${esc(nm(op))}님 차례예요`}</button></div>`;
    $(".lf-x").onclick = () => api.close();
    $(".lf-go").onclick = () => myTurn() && playTurn();
    const b = $(".lf-board"); b.scrollTop = sc;
    if (scrollTo) { const el = root.querySelector(`[data-n="${scrollTo}"]`); if (el) el.scrollIntoView({ block: "center", behavior: "smooth" }); }
    if (G.status === "done") showEnd();
  }
  function modal(html) {
    return new Promise(res => {
      const ov = document.createElement("div"); ov.className = "lf-ov"; ov.innerHTML = `<div class="lf-card">${html}</div>`; root.appendChild(ov);
      ov.querySelectorAll("[data-v]").forEach(b => b.onclick = () => { ov.remove(); res(b.dataset.v); });
    });
  }
  const wait = ms => new Promise(r => setTimeout(r, ms));
  async function spinAnim() {
    const ov = document.createElement("div"); ov.className = "lf-ov"; ov.innerHTML = `<div class="lf-card"><p>룰렛이 돌아가요…</p><div class="lf-spin">?</div></div>`; root.appendChild(ov);
    const n = spin(Math.random), el = ov.querySelector(".lf-spin");
    for (let i = 0; i < 16; i++) { el.textContent = 1 + Math.floor(Math.random() * 10); await wait(50 + i * 12); }
    el.textContent = n; try { navigator.vibrate && navigator.vibrate(30); } catch { } await wait(700); ov.remove(); return n;
  }
  function cardHTML(c) {
    const amt = c.m ? `<div class="amt ${c.m > 0 ? "plus" : "minus"}">${c.m > 0 ? "+" : ""}${won(c.m)} 원</div>` : "";
    return `<div class="big">${c.e}</div><h2>${esc(c.t)}</h2>${c.mission ? `<p style="background:#ffe9f2;border-radius:12px;padding:10px;font-weight:800">💞 ${esc(c.d)}</p><p>둘이 같이 해보세요! ❤️+1</p>` : c.d ? `<p>${esc(c.d)}</p>` : ""}${amt}${c.h && !c.mission ? `<p style="font-weight:800">❤️ +${c.h}</p>` : ""}`;
  }
  async function playTurn() {
    busy = true; render();
    const g = clone(G), n = await spinAnim();
    let pos = g.pos[me], passedPay = 0;
    for (let s = 0; s < n; s++) {
      const nx = NODES[pos].next; if (!nx.length) break;
      if (nx.length > 1) {
        const sec = SECTIONS[NODES[nx[0]].sec];
        const v = await modal(`<div class="big">🔀</div><h2>${esc(sec.fork)}</h2><div class="lf-opts"><button data-v="0"><span class="e">${sec.a.n.split(" ")[0]}</span><span>${esc(sec.a.n.split(" ").slice(1).join(" "))}<small>${esc(sec.a.d)}</small></span></button><button data-v="1"><span class="e">${sec.b.n.split(" ")[0]}</span><span>${esc(sec.b.n.split(" ").slice(1).join(" "))}<small>${esc(sec.b.d)}</small></span></button></div>`);
        pos = nx[+v];
      } else pos = nx[0];
      g.pos[me] = pos; G = g; render(pos); await wait(260);
      if (NODES[pos].k === "pay" && s < n - 1) { const p = payday(g, me, Math.random); passedPay += p; toast(`💰 월급날 지나가며 +${won(p)} 원`); }
      if (NODES[pos].stop) { if (s < n - 1) toast("🛑 멈춤 칸이에요!"); break; }
    }
    const r = land(g, me, pos, Math.random);
    await modal(cardHTML(r.card) + `<button data-v="ok">${r.need ? "선택하기" : "확인"}</button>`);
    if (r.need && r.need.type === "career") {
      const v = await modal(`<div class="big">💼</div><h2>직업을 골라요</h2><div class="lf-opts">${r.need.options.map((j, i) => `<button data-v="${i}"><span class="e">${j.e}</span><span>${esc(j.n)}<small>${j.rnd ? "월급날마다 50~350만 랜덤" : `월급 ${won(j.s)} 원`}</small></span></button>`).join("")}</div>`);
      chooseCareer(g, me, r.need.options[+v]);
    } else if (r.need && r.need.type === "house") {
      const v = await modal(`<div class="big">🏠</div><h2>집을 골라요</h2><p>지금 ${won(g.money[me])} 원 · 모자라면 빚이 돼요 (은퇴 때 이자 25%)</p><div class="lf-opts">${r.need.options.map((h, i) => `<button data-v="${i}"><span class="e">${h.e}</span><span>${esc(h.n)}<small>사는 값 ${won(h.p)} → 은퇴 때 ${won(h.v)}</small></span></button>`).join("")}<button data-v="x"><span class="e">🔑</span><span>전세로 지낼래요<small>집을 사지 않아요</small></span></button></div>`);
      chooseHouse(g, me, v === "x" ? null : r.need.options[+v]);
    }
    addLog(g, me, `🎡 ${n} → ${NODES[pos].e} ${NODES[pos].l}${r.card.m ? ` (${r.card.m > 0 ? "+" : ""}${won(r.card.m)})` : ""}${passedPay ? ` · 월급 +${won(passedPay)}` : ""}`);
    endTurn(g, me);
    busy = false; push(g);
  }
  function push(g) {
    G = g; seenLog = (g.log || []).length; render(g.pos[g.turn]);
    try { opts.save && opts.save(clone(g)); } catch (e) { console.warn(e); }
    scheduleBot();
  }
  function scheduleBot() {
    clearTimeout(botT);
    if (G && G.status === "playing" && G.turn === "bot") botT = setTimeout(() => {
      if (!api.isOpen() || G.turn !== "bot") return;
      const g = autoTurn(clone(G), "bot");
      const l = g.log[g.log.length - 1]; toast(`연습 상대: ${l.t}`); push(g);
    }, 1400);
  }
  function showEnd() {
    if (root.querySelector(".lf-end")) return;
    const op = other(G, me), a = score(G, me), b = score(G, op), win = G.winner === me, draw = G.winner === "draw";
    const row = (l, x, y) => `<tr><td>${l}</td><td>${x}</td><td>${y}</td></tr>`;
    const ov = document.createElement("div"); ov.className = "lf-ov lf-end";
    ov.innerHTML = `<div class="lf-card"><div class="big">${draw ? "🤝" : win ? "🏆" : "🎉"}</div><h2>${draw ? "무승부!" : win ? "내가 더 부자예요!" : `${esc(nm(op))}님 승리!`}</h2>
      <table><tr><th></th><th>${esc(nm(me))}</th><th>${esc(nm(op))}</th></tr>${row("💰 현금", won(a.cash), won(b.cash))}${row("💳 빚 이자", won(a.debt), won(b.debt))}${row("🏠 집", won(a.house), won(b.house))}${row("❤️ 행복(×30만)", won(a.heart), won(b.heart))}${row("<b>합계</b>", `<b>${won(a.total)}</b>`, `<b>${won(b.total)}</b>`)}</table>
      ${opts.onRematch ? `<button data-again>한 판 더</button>` : ""}<button class="sub" data-close>닫기</button></div>`;
    root.appendChild(ov);
    ov.querySelector("[data-close]").onclick = () => api.close();
    const ag = ov.querySelector("[data-again]"); if (ag) ag.onclick = () => opts.onRematch();
  }

  const api = {
    open(o) {
      opts = o || {}; me = opts.me; css();
      if (!root) { root = document.createElement("div"); root.id = "life"; document.body.appendChild(root); }
      root.innerHTML = `<div id="lfMain" style="display:contents"></div><div class="lf-msg"></div>`; main = root.querySelector("#lfMain");
      root.style.display = "flex"; busy = false; G = clone(opts.game); seenLog = (G.log || []).length; render(G.pos[me]); scheduleBot();
    },
    update(g) {
      if (!api.isOpen() || !g || busy) return;
      if (G && g.turnNo === G.turnNo && g.status === G.status) return;
      const news = (g.log || []).slice(seenLog).filter(l => l.by !== me);
      G = clone(g); seenLog = (g.log || []).length; render(g.pos[news.length ? other(g, me) : me]);
      if (news.length) toast(`${nm(news[news.length - 1].by)}: ${news[news.length - 1].t}`);
      if (G.turn === me && G.status === "playing") { setTimeout(() => toast("내 차례예요! 룰렛을 돌려요 🎡"), 2700); try { navigator.vibrate && navigator.vibrate([30, 60, 30]); } catch { } }
    },
    close(fromPop) { if (!root) return; clearTimeout(botT); root.style.display = "none"; if (opts.onClose) try { opts.onClose(!!fromPop); } catch { } },
    isOpen() { return !!root && root.style.display !== "none"; },
    current() { return G; },
    logic: { newGame, autoTurn, score, NODES, ROWS, START, land, endTurn, chooseCareer, chooseHouse, payday },
  };
  window.WooriLife = api;
})();

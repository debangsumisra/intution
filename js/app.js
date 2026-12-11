/* Intuition: puzzles & aptitude practice. Vanilla JS, no build step. */
(function () {
  "use strict";

  // ───────────── Storage ─────────────
  const STORE_KEY = "intuition.v1";
  const defaultState = () => ({ progress: {}, bookmarks: [], streak: { last: null, count: 0 }, tests: [] });

  function load() {
    try {
      const s = JSON.parse(localStorage.getItem(STORE_KEY));
      return Object.assign(defaultState(), s || {});
    } catch (e) {
      return defaultState();
    }
  }
  let state = load();
  const save = () => { try { localStorage.setItem(STORE_KEY, JSON.stringify(state)); } catch (e) {} };

  // ───────────── Helpers ─────────────
  const $app = document.getElementById("app");
  const byId = Object.fromEntries(QUESTIONS.map((q) => [q.id, q]));
  const catById = Object.fromEntries(CATEGORIES.map((c) => [c.id, c]));
  const LETTERS = ["A", "B", "C", "D", "E", "F"];

  const esc = (s) =>
    String(s).replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));

  const todayStr = (d = new Date()) =>
    `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;

  function shuffle(arr) {
    const a = arr.slice();
    for (let i = a.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      [a[i], a[j]] = [a[j], a[i]];
    }
    return a;
  }

  function parseNumber(raw) {
    if (raw == null) return NaN;
    let s = String(raw).trim().replace(/[,₹%°\s]/g, "").replace(/^rs\.?/i, "");
    if (s === "") return NaN;
    const frac = s.match(/^(-?\d+(?:\.\d+)?)\/(\d+(?:\.\d+)?)$/);
    if (frac) return parseFloat(frac[1]) / parseFloat(frac[2]);
    return /^-?\d*\.?\d+$/.test(s) ? parseFloat(s) : NaN;
  }

  function isCorrect(q, value) {
    if (q.type === "mcq") return value === q.answer;
    const n = parseNumber(value);
    return !isNaN(n) && Math.abs(n - q.answer) < 0.011;
  }

  const answerText = (q) => (q.type === "mcq" ? `${LETTERS[q.answer]}. ${q.options[q.answer]}` : String(q.answer));

  function fmtTime(sec) {
    sec = Math.max(0, Math.round(sec));
    const m = Math.floor(sec / 60), s = sec % 60;
    return `${m}:${String(s).padStart(2, "0")}`;
  }

  function touchStreak() {
    const t = todayStr();
    const { last } = state.streak;
    if (last === t) return;
    const y = new Date(); y.setDate(y.getDate() - 1);
    state.streak.count = last === todayStr(y) ? state.streak.count + 1 : 1;
    state.streak.last = t;
  }

  function currentStreak() {
    const { last, count } = state.streak;
    if (!last) return 0;
    const y = new Date(); y.setDate(y.getDate() - 1);
    return last === todayStr() || last === todayStr(y) ? count : 0;
  }

  function recordAttempt(qid, correct) {
    const p = state.progress[qid] || { attempts: 0, solved: false, firstTry: null, last: null };
    p.attempts += 1;
    if (p.firstTry === null) p.firstTry = correct;
    p.last = correct;
    if (correct) p.solved = true;
    p.ts = Date.now();
    state.progress[qid] = p;
    touchStreak();
    save();
  }

  const isBookmarked = (qid) => state.bookmarks.includes(qid);
  function toggleBookmark(qid) {
    state.bookmarks = isBookmarked(qid) ? state.bookmarks.filter((x) => x !== qid) : [...state.bookmarks, qid];
    save();
  }

  function dailyQuestion() {
    const t = todayStr();
    let h = 0;
    for (const ch of t) h = (h * 31 + ch.charCodeAt(0)) >>> 0;
    return QUESTIONS[h % QUESTIONS.length];
  }

  function catStats(catId) {
    const qs = catId ? QUESTIONS.filter((q) => q.cat === catId) : QUESTIONS;
    let attempted = 0, solved = 0, firstTry = 0;
    qs.forEach((q) => {
      const p = state.progress[q.id];
      if (!p) return;
      attempted++;
      if (p.solved) solved++;
      if (p.firstTry) firstTry++;
    });
    return { total: qs.length, attempted, solved, firstTry, acc: attempted ? Math.round((firstTry / attempted) * 100) : 0 };
  }

  // In-page confirm dialog (native confirm() is blocked in some embeds).
  function askConfirm(message, okLabel = "Yes") {
    return new Promise((resolve) => {
      const wrap = document.createElement("div");
      wrap.className = "modal";
      wrap.innerHTML = `<div class="panel modal-box" role="dialog" aria-modal="true">
          <p style="margin:0 0 18px">${esc(message)}</p>
          <div class="row"><span class="spacer"></span>
            <button class="btn ghost" data-a="0">Cancel</button>
            <button class="btn primary" data-a="1">${esc(okLabel)}</button></div></div>`;
      const done = (v) => { wrap.remove(); document.removeEventListener("keydown", onKey, true); resolve(v); };
      const onKey = (e) => { if (e.key === "Escape") { e.stopPropagation(); done(false); } };
      wrap.addEventListener("click", (e) => { if (e.target === wrap) done(false); const a = e.target.closest("[data-a]"); if (a) done(a.dataset.a === "1"); });
      document.addEventListener("keydown", onKey, true);
      document.body.appendChild(wrap);
      wrap.querySelector('[data-a="1"]').focus();
    });
  }

  // ───────────── Router ─────────────
  let cleanup = null;

  function parseHash() {
    const h = location.hash.replace(/^#/, "") || "/";
    const [path, query] = h.split("?");
    return { path, params: new URLSearchParams(query || "") };
  }

  function route() {
    if (cleanup) { cleanup(); cleanup = null; }
    document.onkeydown = null;
    const { path, params } = parseHash();
    const section = path.split("/")[1] || "home";
    document.querySelectorAll("[data-nav]").forEach((a) => a.classList.toggle("active", a.dataset.nav === section));
    window.scrollTo(0, 0);
    if (section === "practice") renderPractice(params);
    else if (section === "test") renderTest();
    else if (section === "stats") renderStats();
    else renderHome();
  }
  window.addEventListener("hashchange", route);

  // ───────────── Home ─────────────
  function renderHome() {
    const all = catStats();
    const dq = dailyQuestion();
    const dqDone = state.progress[dq.id]?.solved;
    const mistakes = QUESTIONS.filter((q) => state.progress[q.id] && !state.progress[q.id].last).length;

    $app.innerHTML = `
      <section class="hero">
        <h1>Think fast. Reason clearly.</h1>
        <p>Practise the logic puzzles, brainteasers, lateral-thinking riddles and quantitative aptitude
           questions that software companies ask in interviews and online assessments.
           Every question has a hint and a step-by-step solution.</p>
        <div class="row">
          <a class="btn primary" href="#/practice">Start practising →</a>
          <a class="btn" href="#/test">Take a timed mock test</a>
        </div>
      </section>

      <div class="grid cols-4 section">
        <div class="panel stat"><div class="num">${all.solved}<span class="muted" style="font-size:1rem"> / ${all.total}</span></div><div class="label">Questions solved</div></div>
        <div class="panel stat"><div class="num">${all.acc}%</div><div class="label">First-try accuracy</div></div>
        <div class="panel stat"><div class="num">🔥 ${currentStreak()}</div><div class="label">Day streak</div></div>
        <div class="panel stat"><div class="num">${state.tests.length}</div><div class="label">Mock tests taken</div></div>
      </div>

      <div class="grid section" style="grid-template-columns: repeat(auto-fit, minmax(300px, 1fr));">
        <div class="panel">
          <div class="row"><h2 style="margin:0">⭐ Puzzle of the day</h2><span class="spacer"></span>
            <span class="badge ${dq.diff}">${dq.diff}</span></div>
          <p class="muted small" style="margin:6px 0 10px">${esc(catById[dq.cat].name)}</p>
          <p style="margin:0 0 14px">${esc(dq.q.length > 170 ? dq.q.slice(0, 170) + "…" : dq.q)}</p>
          <a class="btn ${dqDone ? "" : "primary"}" href="#/practice?q=${dq.id}">${dqDone ? "✓ Solved, view again" : "Solve it"}</a>
        </div>
        <div class="panel">
          <h2>Quick practice</h2>
          <div class="row" style="flex-direction:column; align-items:stretch">
            <a class="btn" href="#/practice?status=unsolved&shuffle=1">🎯 Random unsolved questions</a>
            <a class="btn" href="#/practice?status=mistakes">🔁 Review my mistakes (${mistakes})</a>
            <a class="btn" href="#/practice?status=bookmarked">★ Bookmarked (${state.bookmarks.length})</a>
            <a class="btn" href="#/practice?diff=hard&shuffle=1">🧠 Hard questions only</a>
          </div>
        </div>
      </div>

      <div class="section">
        <h2>Topics</h2>
        <div class="grid cats">
          ${CATEGORIES.map((c) => {
            const s = catStats(c.id);
            const pct = Math.round((s.solved / s.total) * 100);
            return `
              <a class="panel cat-card" href="#/practice?cat=${c.id}">
                <div class="row"><span class="icon">${c.icon}</span><span class="spacer"></span><span class="muted small">${s.solved}/${s.total}</span></div>
                <h3>${esc(c.name)}</h3>
                <p>${esc(c.blurb)}</p>
                <div class="progress"><span style="width:${pct}%"></span></div>
              </a>`;
          }).join("")}
        </div>
      </div>`;
  }

  // ───────────── Practice ─────────────
  let practice = null; // { ids, idx, ui, filters }

  function filterQuestions(f) {
    let list = QUESTIONS.filter((q) => {
      if (f.cat && q.cat !== f.cat) return false;
      if (f.diff && q.diff !== f.diff) return false;
      const p = state.progress[q.id];
      if (f.status === "unsolved" && p?.solved) return false;
      if (f.status === "mistakes" && !(p && p.last === false)) return false;
      if (f.status === "bookmarked" && !isBookmarked(q.id)) return false;
      return true;
    });
    return f.shuffle ? shuffle(list) : list;
  }

  function renderPractice(params) {
    const filters = {
      cat: params.get("cat") || "",
      diff: params.get("diff") || "",
      status: params.get("status") || "",
      shuffle: params.get("shuffle") === "1",
    };
    const jump = params.get("q");
    let ids;
    if (jump && byId[jump]) {
      filters.cat = byId[jump].cat;
      ids = filterQuestions(filters).map((q) => q.id);
    } else {
      ids = filterQuestions(filters).map((q) => q.id);
    }
    practice = { ids, idx: Math.max(0, jump ? ids.indexOf(jump) : 0), ui: {}, filters };
    drawPractice();
  }

  function setFilter(key, value) {
    const f = Object.assign({}, practice.filters, { [key]: value });
    const p = new URLSearchParams();
    if (f.cat) p.set("cat", f.cat);
    if (f.diff) p.set("diff", f.diff);
    if (f.status) p.set("status", f.status);
    if (f.shuffle) p.set("shuffle", "1");
    const qs = p.toString();
    location.hash = "#/practice" + (qs ? "?" + qs : "");
  }

  function drawPractice() {
    const { ids, idx, filters } = practice;
    const q = byId[ids[idx]];
    const cat = filters.cat ? catById[filters.cat] : null;
    const concepts = cat ? CONCEPTS[cat.id] : null;

    const sidebar = `
      <aside class="sidebar">
        <div class="panel">
          <h3>Filters</h3>
          <div class="grid" style="gap:10px">
            <label class="field">Topic
              <select id="f-cat">
                <option value="">All topics</option>
                ${CATEGORIES.map((c) => `<option value="${c.id}" ${filters.cat === c.id ? "selected" : ""}>${esc(c.name)}</option>`).join("")}
              </select>
            </label>
            <label class="field">Difficulty
              <select id="f-diff">
                ${["", "easy", "medium", "hard"].map((d) => `<option value="${d}" ${filters.diff === d ? "selected" : ""}>${d ? d[0].toUpperCase() + d.slice(1) : "All"}</option>`).join("")}
              </select>
            </label>
            <label class="field">Show
              <select id="f-status">
                ${[["", "All questions"], ["unsolved", "Unsolved"], ["mistakes", "My mistakes"], ["bookmarked", "Bookmarked"]]
                  .map(([v, l]) => `<option value="${v}" ${filters.status === v ? "selected" : ""}>${l}</option>`).join("")}
              </select>
            </label>
            <button class="btn ${filters.shuffle ? "primary" : ""}" id="f-shuffle">🔀 Shuffle ${filters.shuffle ? "on" : "off"}</button>
          </div>
        </div>
        ${concepts ? `
          <div class="panel concepts">
            <h3>${cat.icon} Key ideas</h3>
            <ul>${concepts.map((c) => `<li>${esc(c)}</li>`).join("")}</ul>
          </div>` : ""}
        <div class="panel muted small">
          Shortcuts: <kbd>1</kbd>–<kbd>4</kbd> pick an option · <kbd>Enter</kbd> submit / next ·
          <kbd>H</kbd> hint · <kbd>←</kbd> <kbd>→</kbd> move between questions
        </div>
      </aside>`;

    if (!q) {
      $app.innerHTML = `<div class="practice-layout">${sidebar}
        <div class="panel empty"><h2>No questions here yet</h2>
        <p>${filters.status === "mistakes" ? "No mistakes to review. Nice work!" : filters.status === "bookmarked" ? "Click ☆ on a question to bookmark it." : "Try changing the filters."}</p>
        <a class="btn" href="#/practice">Show all questions</a></div></div>`;
      bindFilters();
      return;
    }

    const ui = practice.ui[q.id] || (practice.ui[q.id] = { chosen: null, submitted: false, correct: null, hint: false, sol: false, input: "" });
    const prog = state.progress[q.id];

    const optionsHtml = q.type === "mcq"
      ? `<div class="options">${q.options.map((o, i) => {
          let cls = "option";
          if (ui.submitted) {
            if (i === q.answer) cls += " correct";
            else if (i === ui.chosen) cls += " wrong";
          } else if (i === ui.chosen) cls += " selected";
          return `<button class="${cls}" data-opt="${i}" ${ui.submitted ? "disabled" : ""}><span class="key">${LETTERS[i]}</span><span>${esc(o)}</span></button>`;
        }).join("")}</div>`
      : `<div class="num-answer">
           <input type="text" id="num-input" inputmode="decimal" autocomplete="off" placeholder="Type your answer"
             value="${esc(ui.input)}" ${ui.submitted ? "disabled" : ""} class="${ui.submitted ? (ui.correct ? "correct" : "wrong") : ""}" />
         </div>
         <div class="muted small" style="margin-top:6px">Enter a number (decimals and fractions like 3/4 are accepted).</div>`;

    let feedback = "";
    if (ui.submitted) {
      feedback += ui.correct
        ? `<div class="feedback good"><strong>✓ Correct!</strong></div>`
        : `<div class="feedback bad"><strong>✗ Not quite.</strong>Correct answer: <b>${esc(answerText(q))}</b></div>`;
    }
    if (ui.hint && !ui.sol) feedback += `<div class="feedback hint"><strong>💡 Hint</strong>${esc(q.hint)}</div>`;
    if (ui.sol || ui.submitted) feedback += `<div class="feedback sol"><strong>📘 Solution</strong>${esc(q.sol)}</div>`;

    $app.innerHTML = `
      <div class="practice-layout">
        ${sidebar}
        <div>
          <div class="row" style="margin-bottom:12px">
            <span class="muted">Question ${idx + 1} of ${ids.length}</span>
            <span class="spacer"></span>
            <span class="timer muted" id="q-timer">0:00</span>
          </div>
          <div class="progress" style="margin-bottom:16px"><span style="width:${((idx + 1) / ids.length) * 100}%"></span></div>

          <div class="panel qcard">
            <div class="qmeta">
              <span>${catById[q.cat].icon} ${esc(catById[q.cat].name)}</span>
              <span class="badge ${q.diff}">${q.diff}</span>
              ${prog?.solved ? `<span class="badge" style="color:var(--good)">solved</span>` : prog ? `<span class="badge" style="color:var(--bad)">attempted</span>` : ""}
              <span class="spacer"></span>
              <button class="star ${isBookmarked(q.id) ? "on" : ""}" id="bm" title="Bookmark">${isBookmarked(q.id) ? "★" : "☆"}</button>
            </div>
            <p class="qtext">${esc(q.q)}</p>
            ${optionsHtml}
            ${feedback}
            <div class="qactions">
              <button class="btn ghost" id="prev" ${idx === 0 ? "disabled" : ""}>← Prev</button>
              ${!ui.submitted ? `
                <button class="btn" id="hint" ${ui.hint ? "disabled" : ""}>💡 Hint</button>
                <button class="btn" id="reveal">Show solution</button>
                <span class="spacer"></span>
                <button class="btn primary" id="submit">Submit</button>` : `
                ${!ui.correct ? `<button class="btn" id="retry">↺ Try again</button>` : ""}
                <span class="spacer"></span>
                <button class="btn primary" id="next" ${idx === ids.length - 1 ? "disabled" : ""}>Next →</button>`}
              ${!ui.submitted ? `<button class="btn ghost" id="next" ${idx === ids.length - 1 ? "disabled" : ""}>Skip →</button>` : ""}
            </div>
          </div>
        </div>
      </div>`;

    bindFilters();

    // per-question timer
    if (ui.started == null) ui.started = Date.now();
    const timerEl = document.getElementById("q-timer");
    const tick = () => { timerEl.textContent = fmtTime(((ui.ended || Date.now()) - ui.started) / 1000); };
    tick();
    const iv = setInterval(tick, 1000);
    cleanup = () => clearInterval(iv);

    const go = (d) => {
      const n = practice.idx + d;
      if (n < 0 || n >= practice.ids.length) return;
      practice.idx = n;
      if (cleanup) { cleanup(); cleanup = null; }
      drawPractice();
      window.scrollTo(0, 0);
    };
    const redraw = () => { if (cleanup) { cleanup(); cleanup = null; } drawPractice(); };

    const submit = () => {
      if (ui.submitted) return;
      if (q.type === "mcq") {
        if (ui.chosen == null) return;
        ui.correct = isCorrect(q, ui.chosen);
      } else {
        const inp = document.getElementById("num-input");
        ui.input = inp.value;
        if (isNaN(parseNumber(ui.input))) { inp.focus(); inp.classList.add("wrong"); return; }
        ui.correct = isCorrect(q, ui.input);
      }
      ui.submitted = true;
      ui.ended = Date.now();
      recordAttempt(q.id, ui.correct);
      redraw();
    };

    document.querySelectorAll("[data-opt]").forEach((b) =>
      b.addEventListener("click", () => { ui.chosen = +b.dataset.opt; redraw(); }));
    const inp = document.getElementById("num-input");
    if (inp && !ui.submitted) {
      inp.addEventListener("input", () => { ui.input = inp.value; inp.classList.remove("wrong"); });
      inp.focus();
    }
    document.getElementById("bm").onclick = () => { toggleBookmark(q.id); redraw(); };
    document.getElementById("prev").onclick = () => go(-1);
    const nextBtn = document.getElementById("next");
    if (nextBtn) nextBtn.onclick = () => go(1);
    const hintBtn = document.getElementById("hint");
    if (hintBtn) hintBtn.onclick = () => { ui.hint = true; redraw(); };
    const revealBtn = document.getElementById("reveal");
    if (revealBtn) revealBtn.onclick = () => {
      // Revealing counts as a wrong attempt so it shows up in "My mistakes".
      ui.sol = true; ui.submitted = true; ui.correct = false; ui.ended = Date.now();
      recordAttempt(q.id, false);
      redraw();
    };
    const submitBtn = document.getElementById("submit");
    if (submitBtn) submitBtn.onclick = submit;
    const retryBtn = document.getElementById("retry");
    if (retryBtn) retryBtn.onclick = () => {
      Object.assign(ui, { chosen: null, submitted: false, correct: null, sol: false, input: "", ended: null, started: Date.now() });
      redraw();
    };

    document.onkeydown = (e) => {
      if (document.querySelector(".modal")) return;
      const typing = e.target.tagName === "INPUT" || e.target.tagName === "SELECT";
      if (e.key === "Enter") { e.preventDefault(); ui.submitted ? go(1) : submit(); return; }
      if (typing) return;
      if (/^[1-6]$/.test(e.key) && q.type === "mcq" && !ui.submitted && +e.key <= q.options.length) { ui.chosen = +e.key - 1; redraw(); }
      else if (e.key === "ArrowRight") go(1);
      else if (e.key === "ArrowLeft") go(-1);
      else if (e.key.toLowerCase() === "h" && !ui.submitted) { ui.hint = true; redraw(); }
    };
  }

  function bindFilters() {
    document.getElementById("f-cat").onchange = (e) => setFilter("cat", e.target.value);
    document.getElementById("f-diff").onchange = (e) => setFilter("diff", e.target.value);
    document.getElementById("f-status").onchange = (e) => setFilter("status", e.target.value);
    document.getElementById("f-shuffle").onclick = () => setFilter("shuffle", !practice.filters.shuffle);
  }

  // ───────────── Mock test ─────────────
  let test = null; // { ids, answers, idx, start, duration, finished, cat }

  function renderTest() {
    if (test && !test.finished) return drawTestRunning();
    if (test && test.finished) return drawTestResult();
    drawTestSetup();
  }

  function drawTestSetup() {
    $app.innerHTML = `
      <div class="panel" style="max-width:640px; margin:0 auto">
        <h1>Mock test</h1>
        <p class="muted">A timed set of random questions, like a company's online assessment round.
          You only see answers and solutions at the end.</p>
        <div class="grid" style="gap:14px; margin:20px 0">
          <label class="field">Topic
            <select id="t-cat">
              <option value="">Mixed (all topics)</option>
              <option value="__quant">Quantitative aptitude only</option>
              <option value="__reason">Puzzles &amp; reasoning only</option>
              ${CATEGORIES.map((c) => `<option value="${c.id}">${esc(c.name)}</option>`).join("")}
            </select>
          </label>
          <div class="row">
            <label class="field" style="flex:1">Questions
              <select id="t-n">${[5, 10, 15, 20, 30].map((n) => `<option ${n === 10 ? "selected" : ""}>${n}</option>`).join("")}</select>
            </label>
            <label class="field" style="flex:1">Time per question
              <select id="t-time">
                <option value="60">1 min (fast)</option>
                <option value="90" selected>1.5 min (standard)</option>
                <option value="120">2 min (relaxed)</option>
              </select>
            </label>
          </div>
        </div>
        <button class="btn primary" id="t-start">Start test →</button>
        ${state.tests.length ? `<p class="muted small" style="margin-top:18px">Last score: ${state.tests[state.tests.length - 1].score}/${state.tests[state.tests.length - 1].total}</p>` : ""}
      </div>`;

    document.getElementById("t-start").onclick = () => {
      const cat = document.getElementById("t-cat").value;
      const n = +document.getElementById("t-n").value;
      const per = +document.getElementById("t-time").value;
      const reasoning = ["logic", "lateral", "analytical", "series"];
      let pool = QUESTIONS.filter((q) =>
        !cat ? true : cat === "__quant" ? !reasoning.includes(q.cat) : cat === "__reason" ? reasoning.includes(q.cat) : q.cat === cat);
      const ids = shuffle(pool).slice(0, n).map((q) => q.id);
      test = { ids, answers: {}, idx: 0, start: Date.now(), duration: ids.length * per, finished: false, cat };
      drawTestRunning();
    };
  }

  function finishTest() {
    if (!test || test.finished) return;
    test.finished = true;
    test.end = Date.now();
    let score = 0;
    test.results = {};
    test.ids.forEach((id) => {
      const q = byId[id];
      const a = test.answers[id];
      const answered = a !== undefined && a !== "";
      const ok = answered && isCorrect(q, a);
      test.results[id] = ok;
      if (ok) score++;
      if (answered) recordAttempt(id, ok);
    });
    test.score = score;
    state.tests.push({ date: todayStr(), score, total: test.ids.length, secs: Math.round((test.end - test.start) / 1000), cat: test.cat });
    if (state.tests.length > 50) state.tests = state.tests.slice(-50);
    save();
    if (cleanup) { cleanup(); cleanup = null; }
    drawTestResult();
  }

  function drawTestRunning() {
    const q = byId[test.ids[test.idx]];
    const a = test.answers[q.id];
    const remaining = () => test.duration - (Date.now() - test.start) / 1000;

    $app.innerHTML = `
      <div class="practice-layout">
        <aside class="sidebar">
          <div class="panel">
            <div class="row"><h3 style="margin:0">Time left</h3><span class="spacer"></span><span class="timer" id="t-timer">--:--</span></div>
          </div>
          <div class="panel">
            <h3>Questions</h3>
            <div class="palette">
              ${test.ids.map((id, i) => {
                const ans = test.answers[id];
                return `<button data-jump="${i}" class="${ans !== undefined && ans !== "" ? "answered" : ""} ${i === test.idx ? "current" : ""}">${i + 1}</button>`;
              }).join("")}
            </div>
            <p class="muted small" style="margin:12px 0 0">${Object.values(test.answers).filter((v) => v !== "" && v !== undefined).length} of ${test.ids.length} answered</p>
          </div>
          <button class="btn primary" id="t-finish">Submit test</button>
        </aside>
        <div class="panel qcard">
          <div class="qmeta">
            <span>Question ${test.idx + 1} / ${test.ids.length}</span>
            <span>·</span>
            <span>${catById[q.cat].icon} ${esc(catById[q.cat].name)}</span>
            <span class="badge ${q.diff}">${q.diff}</span>
          </div>
          <p class="qtext">${esc(q.q)}</p>
          ${q.type === "mcq"
            ? `<div class="options">${q.options.map((o, i) =>
                `<button class="option ${a === i ? "selected" : ""}" data-opt="${i}"><span class="key">${LETTERS[i]}</span><span>${esc(o)}</span></button>`).join("")}</div>`
            : `<div class="num-answer"><input type="text" id="num-input" inputmode="decimal" autocomplete="off" placeholder="Type your answer" value="${esc(a ?? "")}" /></div>`}
          <div class="qactions">
            <button class="btn ghost" id="t-prev" ${test.idx === 0 ? "disabled" : ""}>← Prev</button>
            <button class="btn ghost" id="t-clear">Clear answer</button>
            <span class="spacer"></span>
            ${test.idx < test.ids.length - 1
              ? `<button class="btn primary" id="t-next">Save &amp; next →</button>`
              : `<button class="btn primary" id="t-finish2">Finish test</button>`}
          </div>
        </div>
      </div>`;

    const timerEl = document.getElementById("t-timer");
    const tick = () => {
      const r = remaining();
      timerEl.textContent = fmtTime(r);
      timerEl.classList.toggle("low", r < 60);
      if (r <= 0) finishTest();
    };
    tick();
    const iv = setInterval(tick, 1000);
    cleanup = () => clearInterval(iv);

    const redraw = () => { if (cleanup) { cleanup(); cleanup = null; } if (!test.finished) drawTestRunning(); };
    const goTo = (i) => { test.idx = Math.max(0, Math.min(test.ids.length - 1, i)); redraw(); };

    document.querySelectorAll("[data-opt]").forEach((b) =>
      b.addEventListener("click", () => { test.answers[q.id] = +b.dataset.opt; redraw(); }));
    const inp = document.getElementById("num-input");
    if (inp) { inp.addEventListener("input", () => { test.answers[q.id] = inp.value; }); inp.focus(); }
    document.querySelectorAll("[data-jump]").forEach((b) => b.addEventListener("click", () => goTo(+b.dataset.jump)));
    document.getElementById("t-prev").onclick = () => goTo(test.idx - 1);
    document.getElementById("t-clear").onclick = () => { delete test.answers[q.id]; redraw(); };
    const nx = document.getElementById("t-next"); if (nx) nx.onclick = () => goTo(test.idx + 1);
    const confirmFinish = () => {
      const unanswered = test.ids.filter((id) => test.answers[id] === undefined || test.answers[id] === "").length;
      if (!unanswered) return finishTest();
      askConfirm(`You have ${unanswered} unanswered question(s). Submit anyway?`, "Submit").then((ok) => ok && finishTest());
    };
    document.getElementById("t-finish").onclick = confirmFinish;
    const f2 = document.getElementById("t-finish2"); if (f2) f2.onclick = confirmFinish;

    document.onkeydown = (e) => {
      if (document.querySelector(".modal")) return;
      if (e.key === "Enter") { e.preventDefault(); test.idx < test.ids.length - 1 ? goTo(test.idx + 1) : confirmFinish(); return; }
      if (e.target.tagName === "INPUT" || e.target.tagName === "SELECT") return;
      if (/^[1-6]$/.test(e.key) && q.type === "mcq" && +e.key <= q.options.length) { test.answers[q.id] = +e.key - 1; redraw(); }
      else if (e.key === "ArrowRight") goTo(test.idx + 1);
      else if (e.key === "ArrowLeft") goTo(test.idx - 1);
    };
  }

  function drawTestResult() {
    const total = test.ids.length;
    const pct = Math.round((test.score / total) * 100);
    const color = pct >= 70 ? "var(--good)" : pct >= 40 ? "var(--warn)" : "var(--bad)";
    const secs = Math.round((test.end - test.start) / 1000);
    const userAns = (q) => {
      const a = test.answers[q.id];
      if (a === undefined || a === "") return "<i>not answered</i>";
      return esc(q.type === "mcq" ? `${LETTERS[a]}. ${q.options[a]}` : a);
    };

    $app.innerHTML = `
      <div class="grid" style="grid-template-columns: repeat(auto-fit, minmax(280px, 1fr)); align-items:start">
        <div class="panel" style="text-align:center">
          <div class="score-ring" style="background: conic-gradient(${color} ${pct * 3.6}deg, var(--panel-2) 0)">
            <div style="background:var(--panel); width:112px; height:112px; border-radius:50%; display:grid; place-items:center">${pct}%</div>
          </div>
          <h2>${test.score} / ${total} correct</h2>
          <p class="muted">Time taken: ${fmtTime(secs)} · ${pct >= 70 ? "Great job! 🎉" : pct >= 40 ? "Good effort. Review the solutions below." : "Keep practising. Read each solution carefully."}</p>
          <div class="row" style="justify-content:center">
            <button class="btn primary" id="t-again">New test</button>
            <a class="btn" href="#/practice?status=mistakes">Practise mistakes</a>
          </div>
        </div>
        <div class="panel">
          <h3>Answer sheet</h3>
          <div class="palette">
            ${test.ids.map((id, i) => `<button class="${test.results[id] ? "correct" : "wrong"}" onclick="document.getElementById('r-${id}').scrollIntoView({behavior:'smooth'})">${i + 1}</button>`).join("")}
          </div>
        </div>
      </div>
      <div class="section">
        <h2>Review</h2>
        <div class="grid">
          ${test.ids.map((id, i) => {
            const q = byId[id];
            const ok = test.results[id];
            return `
              <div class="panel" id="r-${id}">
                <div class="qmeta"><b>Q${i + 1}</b><span>${catById[q.cat].icon} ${esc(catById[q.cat].name)}</span><span class="badge ${q.diff}">${q.diff}</span>
                  <span class="spacer"></span><span style="color:${ok ? "var(--good)" : "var(--bad)"}; font-weight:600">${ok ? "✓ Correct" : "✗ Wrong"}</span></div>
                <p class="qtext" style="font-size:1rem">${esc(q.q)}</p>
                <p class="small" style="margin:0">Your answer: ${userAns(q)}<br/>Correct answer: <b>${esc(answerText(q))}</b></p>
                <div class="feedback sol"><strong>📘 Solution</strong>${esc(q.sol)}</div>
              </div>`;
          }).join("")}
        </div>
      </div>`;

    document.getElementById("t-again").onclick = () => { test = null; drawTestSetup(); };
  }

  // ───────────── Stats ─────────────
  function renderStats() {
    const all = catStats();
    const byDiff = ["easy", "medium", "hard"].map((d) => {
      const qs = QUESTIONS.filter((q) => q.diff === d);
      const solved = qs.filter((q) => state.progress[q.id]?.solved).length;
      return { d, total: qs.length, solved };
    });
    // weakest topics: lowest first-try accuracy among topics with at least 2 attempts
    const weak = CATEGORIES.map((c) => ({ c, s: catStats(c.id) }))
      .filter((x) => x.s.attempted >= 2)
      .sort((a, b) => a.s.acc - b.s.acc)
      .slice(0, 3);

    $app.innerHTML = `
      <h1>Your progress</h1>
      <p class="muted">Saved in this browser (localStorage).</p>
      <div class="grid cols-4 section">
        <div class="panel stat"><div class="num">${all.attempted}</div><div class="label">Questions attempted</div></div>
        <div class="panel stat"><div class="num">${all.solved}</div><div class="label">Solved</div></div>
        <div class="panel stat"><div class="num">${all.acc}%</div><div class="label">First-try accuracy</div></div>
        <div class="panel stat"><div class="num">🔥 ${currentStreak()}</div><div class="label">Day streak</div></div>
      </div>

      ${weak.length ? `
      <div class="panel section">
        <h2>Focus areas</h2>
        <p class="muted small" style="margin-top:-8px">Your lowest first-try accuracy:</p>
        <div class="row">${weak.map((w) => `<a class="btn" href="#/practice?cat=${w.c.id}">${w.c.icon} ${esc(w.c.name)}: ${w.s.acc}%</a>`).join("")}</div>
      </div>` : ""}

      <div class="panel section">
        <h2>By topic</h2>
        <table>
          <thead><tr><th>Topic</th><th>Solved</th><th>Attempted</th><th>First-try accuracy</th><th style="width:25%">Progress</th></tr></thead>
          <tbody>
            ${CATEGORIES.map((c) => {
              const s = catStats(c.id);
              return `<tr>
                <td><a href="#/practice?cat=${c.id}">${c.icon} ${esc(c.name)}</a></td>
                <td>${s.solved}/${s.total}</td><td>${s.attempted}</td><td>${s.attempted ? s.acc + "%" : "–"}</td>
                <td><div class="progress"><span style="width:${(s.solved / s.total) * 100}%"></span></div></td></tr>`;
            }).join("")}
          </tbody>
        </table>
      </div>

      <div class="grid section" style="grid-template-columns: repeat(auto-fit, minmax(300px, 1fr)); align-items:start">
        <div class="panel">
          <h2>By difficulty</h2>
          ${byDiff.map((x) => `
            <div style="margin-bottom:12px">
              <div class="row small"><span class="badge ${x.d}">${x.d}</span><span class="spacer"></span><span class="muted">${x.solved}/${x.total}</span></div>
              <div class="progress" style="margin-top:6px"><span style="width:${(x.solved / x.total) * 100}%"></span></div>
            </div>`).join("")}
        </div>
        <div class="panel">
          <h2>Recent mock tests</h2>
          ${state.tests.length ? `<table><thead><tr><th>Date</th><th>Score</th><th>Time</th></tr></thead><tbody>
            ${state.tests.slice(-8).reverse().map((t) => `<tr><td>${t.date}</td><td>${t.score}/${t.total}</td><td>${fmtTime(t.secs)}</td></tr>`).join("")}
          </tbody></table>` : `<p class="muted">No tests yet. <a href="#/test">Take one →</a></p>`}
        </div>
      </div>

      <div class="section row">
        <span class="spacer"></span>
        <button class="btn ghost" id="reset" style="color:var(--bad)">Reset all progress</button>
      </div>`;

    document.getElementById("reset").onclick = () => {
      askConfirm("This deletes all your progress, bookmarks and test history. Continue?", "Reset").then((ok) => {
        if (ok) { state = defaultState(); save(); renderStats(); }
      });
    };
  }

  route();
})();

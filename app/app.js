"use strict";
let Q = [], byN = new Map();   // questions of the open catalogue
const $ = id => document.getElementById(id);
const TYPE = { TF: "True/false", SC: "Single choice", MC: "Multiple choice" };
const RULE = { TF: "True or false?", SC: "Select the one answer you think is right.", MC: "Select every answer you think is right. There can be more than one." };
const chapterName = id => (Q.find(q => q.chapter === id) || {}).chapterName || id;

// The exams, with the rules printed at the front of each catalogue. title: how to tell which exam a PDF
// belongs to. pass: share of the points you need. max: points per question. mix: questions per chapter and type.
const EXAMS = {
  eurex: {
    name: "Eurex trader exam", title: /\beurex\b/i, study: window.STUDY,
    site: { name: "Eurex website", url: "https://www.eurex.com/ex-en/trade/exchange-membership/trader-admission" },
    minutes: 20, pass: 0.75, max: { TF: 2, SC: 2, MC: 4 },
    chapters: [{ id: "1", mix: { TF: 5, MC: 4, SC: 6 } }, { id: "2", mix: { TF: 4, MC: 8, SC: 8 } }]
  },
  fwb: {
    name: "FWB trader exam", title: /\bFWB\b|Frankfurter Wertpapierbörse/i, study: window.STUDY_FWB,
    site: { name: "Deutsche Börse Cash Market website", url: "https://www.cashmarket.deutsche-boerse.com/cash-en/trading/admission-to-trading/Trader-Admission" },
    minutes: 30, pass: 0.75, max: { TF: 2, SC: 2, MC: 4 },
    chapters: [{ id: "1", mix: { TF: 2, MC: 4, SC: 9 } }, { id: "2", mix: { TF: 6, MC: 14, SC: 15 } }]
  }
};
let EXAM = EXAMS.eurex;   // the chosen exam
const examOf = c => Object.keys(EXAMS).find(id => EXAMS[id].title.test(c.title)) || "eurex";

// picks: current answer per question in study mode. results: last outcome per question, also from exams.
const fresh = () => ({ view: "practice", filter: "all", shuffle: false, deck: null, pos: 0, results: {}, picks: {}, exam: null });
let S = fresh(), KEY = null;
const save = () => { if (KEY) try { localStorage.setItem(KEY, JSON.stringify(S)); } catch (e) {} };

function el(tag, props, ...kids) {
  const n = document.createElement(tag);
  for (const [k, v] of Object.entries(props || {})) {
    if (k === "class") n.className = v;
    else if (k.startsWith("on")) n.addEventListener(k.slice(2), v);
    else if (v === true) n.setAttribute(k, "");
    else if (v !== false && v != null) n.setAttribute(k, v);
  }
  n.append(...kids.filter(k => k != null && k !== ""));
  return n;
}
const button = (text, onclick, kind = "secondary") => el("button", { class: ("button " + kind).trim(), type: "button", onclick }, text);
function mix(list) {
  const a = [...list];
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}
const isRight = (q, sel) => sel.length === q.correct.length && q.correct.every(i => sel.includes(i));
const toggle = (q, sel, i) => q.type !== "MC" ? [i] : sel.includes(i) ? sel.filter(x => x !== i) : [...sel, i].sort();
function show(view) {
  S.view = view; save(); render();
  const t = ["practice", "exam", "review"].includes(view) ? $("question-title") : $("summary-title");
  t.focus({ preventScroll: true });
  if (view !== "practice" || $("quiz-panel").getBoundingClientRect().top < 0)
    (view === "practice" ? $("quiz-panel") : $("shell")).scrollIntoView();
}

/* ---------- study mode ---------- */
const sections = () => [...new Set(Q.map(q => q.section))];
const isDone = n => !!(S.picks[n] && S.picks[n].done);
function pool(f) {
  if (f === "wrong") return Q.filter(q => S.results[q.number] === "w");
  return f === "all" ? Q : Q.filter(q => q.section === f);
}
// Random order puts questions that are not answered yet first.
const arrange = deck => S.shuffle ? [...mix(deck.filter(n => !isDone(n))), ...mix(deck.filter(isDone))] : [...deck].sort((a, b) => a - b);
function startDeck(filter, fresh) {
  if (!pool(filter).length) filter = "all";
  S.filter = filter;
  const deck = pool(filter).map(q => q.number);
  if (fresh || filter === "wrong") deck.forEach(n => delete S.picks[n]);
  S.deck = arrange(deck);
  S.pos = Math.max(0, S.deck.findIndex(n => !isDone(n)));
  show("practice");
}
function reorder(shuffle) {
  S.shuffle = shuffle;
  S.deck = arrange(S.deck);
  S.pos = Math.max(0, S.deck.findIndex(n => !isDone(n)));
  show("practice");
}
const current = () => byN.get(S.deck[S.pos]);
const pickOf = q => S.picks[q.number] || { sel: [], done: false };
function check() {
  const q = current(), p = pickOf(q);
  if (p.done || !p.sel.length) return;
  p.done = true;
  S.results[q.number] = isRight(q, p.sel) ? "r" : "w";
  save(); render();
  $("next-button").focus({ preventScroll: true });
}
function go(pos) {
  if (pos >= S.deck.length) return show("end");
  S.pos = Math.max(0, pos); show("practice");
}

function addFacts(questions, same) {
  const sum = t => EXAM.chapters.reduce((s, c) => s + c.mix[t] * EXAM.max[t], 0);
  const facts = Facts.find(questions, { same, points: { mc: sum("MC"), all: sum("TF") + sum("SC") + sum("MC") } });
  for (const q of questions) q.fact = facts.get(q.number);
}

/* ---------- test exam ---------- */
function points(q, sel) {
  if (q.type !== "MC") return isRight(q, sel) ? EXAM.max[q.type] : 0;
  return Math.max(0, q.options.reduce((s, _, i) => s + (q.correct.includes(i) === sel.includes(i) ? 1 : -1), 0));
}
const examQ = () => S.exam.qs.map(n => byN.get(n));
const examSel = q => S.exam.sel[q.number] || [];
const answered = () => examQ().filter(q => examSel(q).length).length;
const sumOf = (qs, f) => qs.reduce((s, q) => s + f(q), 0);
const maxOf = qs => sumOf(qs, q => EXAM.max[q.type]);
const enough = () => EXAM.chapters.every(c => Object.entries(c.mix).every(([type, n]) => Q.filter(q => q.chapter === c.id && q.type === type).length >= n));
function startExam() {
  const qs = EXAM.chapters.flatMap(c => mix(Object.entries(c.mix).flatMap(([type, count]) =>
    mix(Q.filter(q => q.chapter === c.id && q.type === type)).slice(0, count)))).map(q => q.number);
  S.exam = { qs, sel: {}, pos: 0, start: Date.now(), end: Date.now() + EXAM.minutes * 60000, done: 0, late: false };
  show("exam"); tick();
}
function examGo(pos) {
  if (pos >= S.exam.qs.length) return show(S.exam.done ? "result" : "confirm");
  S.exam.pos = Math.max(0, pos); show(S.exam.done ? "review" : "exam");
}
function submitExam(late) {
  const x = S.exam;
  x.done = Math.min(Date.now(), x.end); x.late = !!late; x.pos = 0;
  examQ().forEach(q => { if (examSel(q).length) S.results[q.number] = isRight(q, examSel(q)) ? "r" : "w"; });
  show("result");
}
const mmss = ms => { const s = Math.max(0, Math.ceil(ms / 1000)); return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, "0")}`; };
function tick() {
  if (!S.exam || S.exam.done) return;
  const left = S.exam.end - Date.now();
  if (left <= 0) return submitExam(true);
  $("time").textContent = mmss(left);
  $("time").classList.toggle("low", left < 120000);
}

/* ---------- question card ---------- */
function pick(i) {
  const exam = S.view === "exam", q = exam ? examQ()[S.exam.pos] : current();
  if (i >= q.options.length || (!exam && pickOf(q).done)) return;
  const sel = toggle(q, exam ? examSel(q) : pickOf(q).sel, i);
  if (exam) S.exam.sel[q.number] = sel; else S.picks[q.number] = { sel, done: false };
  save();
  document.querySelectorAll("#choice-list input").forEach((input, k) => { input.checked = sel.includes(k); });
  $("check-button").disabled = !sel.length;
  renderTools();
}
function renderContext(q) {
  const box = $("question-context");
  box.hidden = !q.picture;
  box.replaceChildren(...(q.picture ? [el("img", { src: q.picture, alt: "Table belonging to this question, shown as a picture from the catalogue" })] : []));
  if (q.picture && q.note) box.append(el("p", { class: "context-note" }, q.note));
}
function renderChoices(q, sel, reveal) {
  $("choice-legend").textContent = RULE[q.type];
  $("choices").disabled = reveal;
  $("choice-list").replaceChildren(...q.options.map((text, i) => {
    const on = sel.includes(i), ok = q.correct.includes(i), round = q.type === "MC" ? "" : " round";
    const state = !reveal ? "" : ok ? " is-right" : on ? " is-wrong" : "";
    const mark = !state ? "" : ok ? (on ? "Correct, you chose this" : q.type === "MC" ? "Correct, you missed this" : "Correct answer") : "Wrong, you chose this";
    const input = el("input", { class: "choice-control", type: round ? "radio" : "checkbox", name: "choice", value: i, onchange: () => pick(i) });
    input.checked = on;
    return el("label", { class: "choice" + state }, input,
      el("span", { class: "choice-card" },
        el("span", { class: "choice-letter" }, "ABCD"[i]),
        el("span", { class: "choice-control" + round, "aria-hidden": "true" }),
        el("span", { class: "choice-text" }, text, mark ? el("span", { class: "choice-mark" }, mark) : null)));
  }));
}
function renderFeedback(q, sel, reveal, pts) {
  const box = $("feedback");
  box.hidden = !reveal;
  if (!reveal) return box.replaceChildren();
  const right = isRight(q, sel);
  box.className = "feedback " + (right ? "correct" : "incorrect");
  box.replaceChildren(
    el("strong", null, (right ? "Correct!" : sel.length ? "Not quite." : "Not answered.") + (pts != null ? ` ${pts} of ${EXAM.max[q.type]} points.` : "")),
    ...(right ? [el("span", null, q.type === "MC" ? "You selected all the correct answers." : "You selected the correct answer.")]
      : [el("span", null, q.correct.length === 1 ? "The correct answer is:" : "The correct answers are:"),
        el("ul", null, ...q.correct.map(i => el("li", null, q.options[i])))]));
}
function renderNote(q, reveal) {
  const box = $("study-note");
  reveal = reveal && !!(q.why || q.fact);
  box.hidden = !reveal;
  if (!reveal) return box.replaceChildren();
  box.replaceChildren(
    el("p", { class: "context-title" }, "Study note"),
    ...(q.why ? [el("h3", null, "What the terms mean"),
      el("dl", null, ...q.terms.map(t => el("div", null, el("dt", null, EXAM.study.terms[t][0]), el("dd", null, EXAM.study.terms[t][1])))),
      el("h3", null, "Why this is the answer"),
      ...q.why.split("\n").map(p => el("p", null, p))] : []),
    ...(q.grid ? [el("div", { class: "context-table-wrap" }, el("table", { class: "note-grid" },
      el("thead", null, el("tr", null, ...q.grid.head.map(h => el("th", { scope: "col" }, h)))),
      el("tbody", null, ...q.grid.rows.map(r => el("tr", null, ...r.map(c => el("td", null, c)))))))] : []),
    ...(q.ex ? [el("h3", null, "Example"), el("p", null, q.ex)] : []),
    ...(q.diff ? [el("div", { class: "differs" }, el("h3", null, "Catalogue and current rules differ"), el("p", null, q.diff))] : []),
    ...(q.why ? [el("p", { class: "note-source" }, `Written by AI, not part of the catalogue. Source: ${q.src}.`)] : []),
    ...(q.fact ? [el("div", { class: "fun-fact" }, el("h3", null, "Fun fact"), el("p", null, q.fact))] : []));
}
const short = t => t.length > 90 ? t.slice(0, 88) + "…" : t;
function renderTools() {
  const v = S.view, study = v === "practice", x = S.exam;
  const picker = $("question-picker");
  if (study) {
    const done = S.deck.filter(isDone), right = done.filter(n => isRight(byN.get(n), S.picks[n].sel)).length;
    $("score").textContent = `${right} correct · ${done.length} answered`;
    $("set-picker").replaceChildren(
      el("option", { value: "all" }, `All questions (${Q.length})`),
      ...sections().map(s => el("option", { value: s }, `${s} (${pool(s).length})`)),
      el("option", { value: "wrong", disabled: !pool("wrong").length && S.filter !== "wrong" }, `My wrong answers (${pool("wrong").length})`));
    $("set-picker").value = S.filter;
    picker.replaceChildren(...S.deck.map((n, i) => el("option", { value: i }, short(`Question ${n} · ${byN.get(n).question}`))));
    picker.value = S.pos;
    $("order-status").textContent = S.shuffle ? "Random order" : "Original order";
    $("shuffle-again-button").hidden = !S.shuffle;
    $("order-tool").classList.toggle("plain", !S.shuffle);
    $("shuffle-button").textContent = S.shuffle ? "Original order" : "Shuffle questions";
  } else {
    $("score").textContent = v === "exam" ? `${answered()} answered` : `${sumOf(examQ(), q => points(q, examSel(q)))} of ${maxOf(examQ())} points`;
    picker.replaceChildren(...examQ().map((q, i) => {
      const sel = examSel(q), word = v === "exam" ? (sel.length ? "answered" : "not answered") : isRight(q, sel) ? "correct" : sel.length ? "wrong" : "not answered";
      return el("option", { value: i }, `Question ${i + 1} · ${word}`);
    }));
    picker.value = x.pos;
  }
}
function renderQuestion() {
  const v = S.view, study = v === "practice", x = S.exam;
  const q = study ? current() : examQ()[x.pos], p = study ? pickOf(q) : { sel: examSel(q), done: v === "review" };
  const pos = study ? S.pos : x.pos, count = study ? S.deck.length : x.qs.length, last = pos === count - 1;
  $("position").textContent = `Question ${pos + 1} of ${count}`;
  const track = document.querySelector(".progress-track");
  track.setAttribute("aria-valuemax", count); track.setAttribute("aria-valuenow", pos + 1);
  $("progress-fill").style.width = `${(pos + 1) / count * 100}%`;
  $("question-category").textContent = v === "exam" ? `${TYPE[q.type]} · ${EXAM.max[q.type]} points`
    : `${q.chapterName} · Question ${q.number}, page ${q.page}`;
  $("question-title").textContent = q.question;
  renderContext(q);
  renderChoices(q, p.sel, p.done);
  renderFeedback(q, p.sel, p.done, v === "review" ? points(q, p.sel) : null);
  renderNote(q, p.done);
  $("answer-row").hidden = !study;
  $("check-button").textContent = p.done ? "Answer checked" : "Check answer";
  $("check-button").disabled = p.done || !p.sel.length;
  $("again-button").hidden = !p.done || isRight(q, p.sel);
  $("previous-button").disabled = pos === 0;
  $("next-button").textContent = !last ? "Next →" : study ? "Finish quiz →" : v === "exam" ? "Hand in →" : "Results →";
  $("middle-button").hidden = study || last;
  $("middle-button").textContent = v === "exam" ? "Hand in" : "Results";
  $("cancel-button").hidden = v !== "exam";
  renderTools();
}

/* ---------- summary card: end of set, exam start, hand in, result ---------- */
const head = (eyebrow, title) => [el("p", { class: "eyebrow" }, eyebrow), el("h2", { id: "summary-title", tabindex: "-1" }, title)];
const copy = text => el("p", { class: "summary-copy" }, text);
const actions = (...b) => el("div", { class: "summary-actions" }, ...b);
const table = (heads, rows) => el("div", { class: "context-table-wrap" }, el("table", { class: "plain-table" },
  el("thead", null, el("tr", null, ...heads.map(h => el("th", { scope: "col" }, h)))),
  el("tbody", null, ...rows.map(r => el("tr", null, ...r.map(c => el("td", null, String(c))))))));
const missed = () => pool("wrong").length ? button("Practise wrong answers", () => startDeck("wrong")) : null;
const toStudy = () => button("Back to study mode", () => show("practice"), "tertiary");
const CARDS = {
  setup() {
    const site = el("a", { href: EXAM.site.url, target: "_blank", rel: "noopener" }, EXAM.site.name);
    const message = el("div", { class: "error-message setup-message", role: "alert" }, problem);
    if (!problem) message.hidden = true;
    const first = el("li", null, `Download the question catalogue for the ${EXAM.name} (“Questions and answers”, a PDF) from the `, site, ".");
    if (folder) return [...head("Getting started", "Add your question catalogue"), copy("The questions are not part of this project. You add the official PDF yourself."),
      el("ol", { class: "steps" }, first, el("li", null, "Put it into the ", el("code", null, "pdfs"), " folder of this project. Any file name works."), el("li", null, "Come back here and check again.")),
      message, actions(button("Check again", () => start(), ""))];
    const input = el("input", { type: "file", accept: "application/pdf,.pdf", "aria-label": "Choose the PDF" });
    input.addEventListener("change", () => input.files[0] && openFile(input.files[0]));
    return [...head("Getting started", "Choose your question catalogue"), copy("The questions are not part of this project. You add the official PDF yourself. It is read here in your browser and never uploaded."),
      el("ol", { class: "steps" }, first, el("li", null, "Choose the file here.")), message,
      actions(el("label", { class: "button file-label" }, "Choose PDF", input)),
      el("p", { class: "summary-copy", style: "margin-top:20px" }, "Tip: start the app with ", el("code", null, "python3 start.py"), " and it finds the PDFs in the ", el("code", null, "pdfs"), " folder by itself.")];
  },
  end() {
    const done = S.deck.filter(isDone), right = done.filter(n => isRight(byN.get(n), S.picks[n].sel)).length, left = S.deck.length - done.length;
    return [...head("Session complete", "Your results"),
      copy(left ? `You answered ${done.length} of ${S.deck.length} questions.` : "You answered every question in this set."),
      el("div", { class: "score-row" }, el("span", { class: "score-number" }, `${done.length ? Math.round(right / done.length * 100) : 0}%`),
        el("span", { class: "score-label" }, `${right} correct out of ${done.length} answered`)),
      actions(pool("wrong").length ? button("Review missed questions", () => startDeck("wrong"), "") : null,
        left ? button("Go to unanswered questions", () => go(S.deck.findIndex(n => !isDone(n)))) : null,
        button("Start again", () => startDeck(S.filter, true)), button("Test exam", () => show("intro")))];
  },
  intro() {
    const sum = (c, f) => Object.entries(c.mix).reduce((s, [t, n]) => s + n * f(t), 0);
    const rows = EXAM.chapters.map(c => [chapterName(c.id), c.mix.TF, c.mix.MC, c.mix.SC, sum(c, () => 1), sum(c, t => EXAM.max[t])]);
    const [tf, mc, sc, count, max] = [1, 2, 3, 4, 5].map(k => sumOf(rows, r => r[k]));
    return [...head("Test exam", `${count} questions in ${EXAM.minutes} minutes`),
      copy(`The questions are picked at random, in the same mix as the real exam. You see the results after you hand in. You pass with ${EXAM.pass * 100} percent of the points, so you need ${Math.ceil(max * EXAM.pass)} of ${max}.`),
      table(["Subject", "TF", "MC", "SC", "Total", "Points"], [...rows, ["Total", tf, mc, sc, count, max]]),
      el("ul", null,
        el("li", null, "True/false (TF) and single choice (SC): 2 points if you get it right."),
        el("li", null, "Multiple choice (MC): up to 4 points. Each option you judge correctly, ticked or left empty, adds 1 point. Each one you judge wrongly takes 1 away. A question never goes below 0.")),
      el("p", { class: "summary-copy", style: "margin-top:16px" }, el("strong", null, "Fun fact: "), `a guess never costs you points. If you have no idea in a multiple-choice question, tick every option. The worst you can get is 0, and across your catalogue it brings ${Facts.tickAll(Q)} of 4 points on average.`),
      ...(enough() ? [] : [el("p", { class: "error-message setup-message" }, "This catalogue does not have enough questions of each type for a full exam.")]),
      actions(enough() ? button("Start exam", startExam, "") : null, toStudy())];
  },
  confirm() {
    const n = S.exam.qs.length, open = n - answered(), first = examQ().findIndex(q => !examSel(q).length);
    return [...head("Test exam", "Hand in the exam?"),
      copy(open ? `${open} of ${n} questions ${open === 1 ? "is" : "are"} not answered and will score 0 points. The clock is still running.` : `You have answered all ${n} questions.`),
      actions(button("Hand in now", () => submitExam(false), ""), button(open ? "Go to first unanswered question" : "Back to the questions", () => examGo(open ? first : S.exam.pos)))];
  },
  result() {
    const x = S.exam, qs = examQ(), got = q => points(q, examSel(q)), p = sumOf(qs, got), max = maxOf(qs), ok = p >= max * EXAM.pass;
    const row = (name, g) => [name, `${g.filter(q => isRight(q, examSel(q))).length} of ${g.length}`, `${sumOf(g, got)} of ${maxOf(g)}`];
    return [...head("Test exam result", ok ? "Passed" : "Not passed"),
      copy((x.late ? "Time ran out and the exam was handed in automatically." : `Time used: ${mmss(x.done - x.start)}.`) + ` You answered ${answered()} of ${qs.length} questions.`),
      el("div", { class: "score-row" }, el("span", { class: "score-number " + (ok ? "passed" : "failed") }, `${Math.floor(p / max * 100)}%`),
        el("span", { class: "score-label" }, `${p} of ${max} points. You need ${EXAM.pass * 100}%.`)),
      table(["Subject", "Fully correct", "Points"], [...EXAM.chapters.map(c => row(chapterName(c.id), qs.filter(q => q.chapter === c.id))), row("Total", qs)]),
      actions(button("Review the questions", () => examGo(0), ""), missed(), button("New test exam", () => show("intro")), toStudy())];
  }
};

/* ---------- page ---------- */
function render() {
  const v = S.view, card = CARDS[v], live = v === "exam";
  $("shell").className = "shell" + (live ? " exam-live" : "");
  $("intro").hidden = v !== "practice";
  $("quiz-panel").hidden = !!card;
  $("summary-panel").hidden = !card;
  $("clock").hidden = !live;
  $("source-note").hidden = v === "setup";
  $("set-tool").hidden = $("order-tool").hidden = v !== "practice";
  if (live) $("source-note").hidden = true;
  if (card) $("summary-panel").replaceChildren(...card().filter(Boolean)); else renderQuestion();
}
function twoStep(id, label, ask, run) {
  let armed = 0;
  const b = $(id), calm = () => { clearTimeout(armed); armed = 0; b.textContent = label; };
  b.addEventListener("click", () => {
    if (armed) { calm(); run(); return; }
    b.textContent = ask; armed = setTimeout(calm, 4000);
  });
}
const study = () => S.view === "practice";
$("exam-button").addEventListener("click", () => show("intro"));
$("shuffle-button").addEventListener("click", () => reorder(!S.shuffle));
$("shuffle-again-button").addEventListener("click", () => reorder(true));
$("set-picker").addEventListener("change", e => startDeck(e.target.value));
$("question-picker").addEventListener("change", e => study() ? go(+e.target.value) : examGo(+e.target.value));
$("check-button").addEventListener("click", check);
$("again-button").addEventListener("click", () => { delete S.picks[current().number]; show("practice"); });
$("previous-button").addEventListener("click", () => study() ? go(S.pos - 1) : examGo(S.exam.pos - 1));
$("next-button").addEventListener("click", () => study() ? go(S.pos + 1) : examGo(S.exam.pos + 1));
$("middle-button").addEventListener("click", () => show(S.exam.done ? "result" : "confirm"));
twoStep("reset-button", "Reset progress", "Click again to reset", () => { S.results = {}; S.picks = {}; startDeck("all"); });
twoStep("cancel-button", "Cancel exam", "Click again to cancel", () => { S.exam = null; show("practice"); });
document.addEventListener("keydown", e => {
  if (e.ctrlKey || e.metaKey || e.altKey || e.repeat || e.target.closest("select") || !["practice", "exam"].includes(S.view)) return;
  if (/^[1-4]$/.test(e.key)) { e.preventDefault(); pick(+e.key - 1); return; }
  if (e.key !== "Enter" || e.target.closest("button")) return;
  e.preventDefault();
  if (study() && !pickOf(current()).done) check(); else $("next-button").click();
});
setInterval(tick, 500);
document.addEventListener("visibilitychange", tick);

/* ---------- exam and catalogue ---------- */
const CHOSEN = "trader-exam-practice:exam";
// The catalogue used last, kept for each exam. Eurex has the name from the time when it was the only exam.
const saved = id => "trader-exam-practice:catalogue" + (id === "eurex" ? "" : ":" + id);
let folder = false, files = [], unreadable = "", problem = "";   // folder: started with start.py, which lists the PDFs

const label = c => [c.version && `Version ${c.version}`, c.date].filter(Boolean).join(" · ") || c.name;
const store = { get(k) { try { return JSON.parse(localStorage.getItem(k)); } catch (e) { return null; } }, set(k, v) { try { localStorage.setItem(k, JSON.stringify(v)); } catch (e) {} } };
const checksum = s => Catalogue.idOf({ question: s, options: [], correct: [] });
const chosen = () => { const id = store.get(CHOSEN); return EXAMS[id] ? id : null; };

function addNotes(c) {
  const { notes, version, answers } = EXAM.study, byNumber = new Map(Object.values(notes).map(n => [n.n, n]));
  const pattern = checksum(c.questions.map(q => q.number + q.type + q.correct.join("")).join("x"));
  const translation = c.version === version && pattern === answers, where = new Map();   // note number -> question number
  for (const q of c.questions) {
    const { n, ...note } = notes[q.id] || (translation && byNumber.get(q.number)) || {};
    if (n) where.set(n, q.number);
    Object.assign(q, note);
  }
  // Fun facts are worked out from the questions in this PDF.
  const same = EXAM.study.same.filter(s => s.notes.every(n => where.has(n))).map(s => ({ numbers: s.notes.map(n => where.get(n)), fact: s.fact }));
  addFacts(c.questions, same);
}
function setExam(id) {
  EXAM = EXAMS[id]; store.set(CHOSEN, id);
  document.title = EXAM.name; $("exam-picker").value = id;
}
// Opens the catalogue used last for this exam, or asks for one.
function openExam(id) {
  const last = store.get(saved(id)), own = files.filter(f => examOf(f) === id);
  const c = folder ? own.find(f => last && f.name === last.name) || own[0] : last && last.questions && examOf(last) === id && last;
  if (c) return openCatalogue(c);
  setExam(id); setup(unreadable);
}
function openCatalogue(c) {
  setExam(examOf(c));
  addNotes(c);
  Q = c.questions; byN = new Map(Q.map(q => [q.number, q]));
  KEY = "trader-exam-practice:" + checksum(Q.map(q => q.id).join("x"));
  S = Object.assign(fresh(), store.get(KEY));
  const known = list => Array.isArray(list) && list.length > 0 && list.every(n => byN.has(n));
  if (!S.exam || !known(S.exam.qs)) {
    S.exam = null;
    if (["exam", "confirm", "result", "review"].includes(S.view)) S.view = "practice";
  }
  if (!["practice", "exam", "review"].includes(S.view) && !CARDS[S.view]) S.view = "practice";
  if (!known(S.deck)) { S.filter = "all"; S.deck = arrange(Q.map(q => q.number)); S.pos = 0; }
  if (S.pos >= S.deck.length) S.pos = 0;
  $("study-count").textContent = `Study mode · ${Q.length} questions`;
  renderCatalogue(c);
  save(); render(); tick();
}
function renderCatalogue(c) {
  const box = $("catalogue"), id = examOf(c), own = files.filter(f => examOf(f) === id);
  if (own.length > 1) {
    const s = el("select", { "aria-label": "Question catalogue" }, ...own.map((f, i) => el("option", { value: i }, f.label)));
    s.value = own.indexOf(c);
    s.addEventListener("change", () => { store.set(saved(id), { name: own[s.value].name }); openCatalogue(own[s.value]); });
    box.replaceChildren(s);
  } else if (folder) box.replaceChildren(label(c));
  else box.replaceChildren(label(c) + " · ", el("button", { class: "link-button", type: "button", onclick: () => { store.set(saved(id), null); setup(); } }, "Change PDF"));
}
function setup(message = "") {
  problem = message; KEY = null; S = fresh(); Q = []; byN = new Map();
  $("catalogue").replaceChildren();
  S.view = "setup"; render();
}
async function parse(data, name) {
  const c = await Catalogue.read(new Uint8Array(data));
  if (c.skipped.length) console.warn(`${name}: could not read question ${c.skipped.join(", ")}`);
  return Object.assign(c, { name });
}
async function openFile(file) {
  try {
    const c = await parse(await file.arrayBuffer(), file.name);
    store.set(saved(examOf(c)), c); openCatalogue(c);
  } catch (e) { setup(`${file.name}: ${e.message}`); }
}
async function start() {
  let names = null;
  try { const r = await fetch("/pdfs.json", { cache: "no-store" }); if (r.ok) names = await r.json(); } catch (e) {}
  folder = Array.isArray(names); files = [];
  const errors = [];
  for (const name of names || []) {
    try { files.push(await parse(await (await fetch("/pdfs/" + encodeURIComponent(name), { cache: "no-store" })).arrayBuffer(), name)); }
    catch (e) { errors.push(`${name}: ${e.message}`); }
  }
  unreadable = errors.join(" ");
  const day = c => c.date.split(".").reverse().join("");
  files.sort((p, q) => day(q).localeCompare(day(p)) || p.name.localeCompare(q.name));
  files.forEach(f => { f.label = label(f); });
  files.forEach(f => { if (files.filter(g => examOf(g) === examOf(f) && label(g) === label(f)).length > 1) f.label = `${label(f)} · ${f.name}`; });
  // Without a choice yet, the exam follows from the catalogue used last or the newest PDF in the folder.
  const last = store.get(saved("eurex"));
  openExam(chosen() || examOf(files.find(f => last && f.name === last.name) || files[0] || last || {}));
}
$("exam-picker").append(...Object.entries(EXAMS).map(([id, e]) => el("option", { value: id }, e.name)));
$("exam-picker").addEventListener("change", e => openExam(e.target.value));
if (chosen()) setExam(chosen());   // show it while the PDFs are being read
start();

// Fun facts: looks for patterns in the questions that were read from the PDF.
//
// Nothing here is a fixed result. Every number is counted in the open catalogue, and a pattern is only
// mentioned if it really holds there. Each question gets at most one fact.
"use strict";
(() => {
  const LANGUAGES = {
    en: {
      detect: /^true$/i,
      all: /^all (of )?(the )?(answers|above|steps|options)/i,
      none: /^none of/i,
      reversed: q => /\b(not|wrong|false|incorrect)\b/i.test(q),
      words: { always: ["always", /\balways\b/i], only: ["only", /\bonly\b/i], notAll: ["not all", /\bnot all\b/i] },
      office: ["Trading Surveillance Office", /\btrading surveillance office\b/i]
    },
    de: {
      detect: /^richtig$/i,
      all: /^(alle (antworten|oben|genannten)|es gibt alle)/i,
      none: /^keine (antwort|der)/i,
      reversed: q => /^(was|welche\w*)\b[^,]*\b(nicht|falsch|keine?)\b/i.test(q),
      words: { always: ["immer", /\bimmer\b/i], only: ["nur", /\bnur\b/i], notAll: ["nicht alle", /\bnicht alle\b/i] },
      office: ["Handelsüberwachungsstelle", /\bhandelsüberwachungsstelle\b/i]
    }
  };

  const list = n => n.length < 2 ? n.join("") : `${n.slice(0, -1).join(", ")} and ${n.at(-1)}`;
  const unique = n => [...new Set(n)].sort((a, b) => a - b);
  const percent = (a, b) => `${Math.round(a / b * 100)}%`;

  // same: [{ numbers, fact }] for questions that are known to test the same thing.
  function find(questions, { same = [], points = null } = {}) {
    const facts = new Map(), by = t => questions.filter(q => q.type === t), tf = by("TF"), sc = by("SC"), mc = by("MC");
    const lang = Object.values(LANGUAGES).find(l => tf.some(q => l.detect.test(q.options[0])));
    const give = (number, text) => { if (!facts.has(number)) facts.set(number, text); };

    if (lang) {
      const offers = kind => sc.flatMap(q => q.options.flatMap((o, i) => lang[kind].test(o) ? [{ q, right: q.correct[0] === i }] : []));
      const all = offers("all"), none = offers("none"), special = new Set([...all, ...none].map(x => x.q.number));
      const everything = new Set(all.filter(x => x.right).map(x => x.q.number));
      const reversed = new Set([...sc, ...mc].filter(q => lang.reversed(q.question)).map(q => q.number));

      // Is the statement in this option true? In a reversed question the false statements are the ones to tick.
      const isTrue = (q, i) => everything.has(q.number) || q.correct.includes(i) !== reversed.has(q.number);
      const using = test => [...sc, ...mc].flatMap(q => q.options.flatMap((o, i) =>
        test.test(o) && o.split(/\s+/).length > 3 && !lang.all.test(o) && !lang.none.test(o) ? [{ n: q.number, ok: isTrue(q, i) }] : []));

      // "All of them" and "none of them"
      for (const [kind, name] of [[all, "An option that says all the others are right"], [none, "“None of the above”"]]) {
        const right = kind.filter(x => x.right).map(x => x.q.number), n = kind.length;
        if (n < 2) continue;
        for (const x of kind) give(x.q.number,
          right.length === n ? `${name} is offered in ${n} questions, and it is the answer every time: ${list(right)}.`
          : !right.length ? `${name} is offered in ${n} questions, and it is never the answer.`
          : right.length === 1 && x.right ? `${name} is offered in ${n} questions. This is the only one where it is the answer.`
          : `${name} is offered in ${n} questions and is the answer ${right.length === 1 ? `only once, in question ${right[0]}` : `in only ${right.length} of them: ${list(right)}`}.`);
      }
      // Every box ticked
      const full = mc.filter(q => q.correct.length === q.options.length).map(q => q.number);
      if (full.length && full.length <= mc.length / 4) full.forEach(n => give(n, full.length === 1 ? "This is the only multiple-choice question where every option is right."
        : `In only ${full.length} of the ${mc.length} multiple-choice questions is every option right: ${list(full)}.`));

      // Signal words
      const signal = key => {
        const [term, test] = lang.words[key], word = term[0].toUpperCase() + term.slice(1), uses = using(test), wrong = uses.filter(u => !u.ok).length, n = uses.length;
        if (n < 2) return;
        const bad = wrong / n >= 0.7, good = wrong === 0;
        if (!bad && !good) return;
        const rest = unique(uses.filter(u => u.ok).map(u => u.n));
        for (const u of uses) give(u.n,
          good ? `“${word}” is a good sign here: ${n === 2 ? "both" : `all ${n}`} answer options that use it are true (questions ${list(unique(uses.map(x => x.n)))}).`
          : wrong === n ? `“${word}” is a warning sign: all ${n} answer options that use it are false (questions ${list(unique(uses.map(x => x.n)))}).`
          : `“${word}” is a warning sign: ${wrong} of the ${n} answer options that use it are false.` + (u.ok ? " This question has one of the exceptions." : ` The exceptions are in question${rest.length === 1 ? "" : "s"} ${list(rest)}.`));
        const own = tf.filter(q => test.test(q.question)), yes = own.filter(q => q.correct[0] === 0).map(q => q.number);
        if (bad && key === "always") for (const q of own) give(q.number,
          `“${word}” is usually a warning sign: ${wrong === n ? `all ${n}` : `${wrong} of the ${n}`} answer options that use it are false. Among true/false statements it is less clear: ${yes.length} of ${own.length} with this word ${yes.length === 1 ? "is" : "are"} true.`);
      };
      signal("always"); signal("notAll");

      // Known pairs
      for (const s of same) if (s.numbers.length > 1) unique(s.numbers).forEach(n => give(n, `Questions ${list(unique(s.numbers))} ${s.fact}`));

      signal("only");

      // What the surveillance office is said to do
      const [office, test] = lang.office, about = [...using(test), ...tf.filter(q => test.test(q.question)).map(q => ({ n: q.number, ok: q.correct[0] === 0 }))];
      const wrong = about.filter(a => !a.ok).length;
      if (about.length >= 4 && wrong / about.length >= 0.7) for (const n of new Set([...about.filter(a => !a.ok).map(a => a.n), ...sc.concat(mc).filter(q => test.test(q.question)).map(q => q.number)]))
        give(n, `${about.length} statements in this catalogue mention the ${office}, and ${wrong} of them are false. It watches, investigates and reports. It does not decide or punish.`);

      // Reversed questions
      const back = [...reversed].sort((a, b) => a - b), many = back.filter(n => mc.some(q => q.number === n));
      if (back.length > 2) back.forEach(n => give(n, `${back.length} questions in this catalogue ask for what is wrong, false or does not apply. `
        + (many.length === 1 && many[0] === n ? "This is the only one of them with more than one answer." : "This is one of them, so read the question twice.")));

      // Single choice: do position or length help?
      const plain = sc.filter(q => !special.has(q.number));
      const longest = plain.filter(q => { const l = q.options.map(o => o.length), m = Math.max(...l); return l.filter(x => x === m).length === 1 && l.indexOf(m) === q.correct[0]; }).length;
      const spots = [0, 1, 2, 3].map(i => sc.filter(q => q.correct[0] === i).length), top = Math.max(...spots), free = sc.filter(q => !facts.has(q.number));
      if (plain.length >= 10 && free[0]) give(free[0].number, longest / plain.length > 0.45
        ? `The longest answer is right in ${longest} of ${plain.length} single-choice questions. That is more than chance.`
        : `The longest answer is no hint: it is right in only ${longest} of ${plain.length} single-choice questions.`);
      if (sc.length >= 10 && free[1]) give(free[1].number, `${"ABCD"[spots.indexOf(top)]} is the most common right answer in single-choice questions, with ${top} of ${sc.length}.`
        + (top / sc.length < 0.45 ? " That is not enough to rely on." : " That is well above chance."));
    }

    // Multiple choice and true/false: facts that need no words
    const options = mc.reduce((s, q) => s + q.options.length, 0), ticked = mc.reduce((s, q) => s + q.correct.length, 0);
    const general = [], least = Math.min(...mc.map(q => q.correct.length)), average = tickAll(questions);
    if (mc.length >= 10) {
      general.push(`${percent(ticked, options)} of all options in the multiple-choice questions are right (${ticked} of ${options}).` + (ticked / options > 0.5 ? " If you are unsure about a single option, ticking it is the better bet." : " If you are unsure about a single option, leaving it empty is the better bet."));
      if (least > 1) general.push(`Every multiple-choice question in this catalogue has at least ${least} right answers.`);
      if (points) general.push(`Multiple-choice questions bring ${points.mc} of the ${points.all} points in the exam.`);
      general.push(`No idea at all? Tick every option. You cannot go below 0, and across this catalogue it brings ${average} of 4 points on average.`);
    }
    mc.filter(q => !facts.has(q.number)).slice(0, general.length).forEach((q, i) => give(q.number, general[i]));
    const yes = tf.filter(q => q.correct[0] === 0).length;
    if (tf.length >= 10) for (const side of [0, 1]) {
      const q = tf.find(q => !facts.has(q.number) && q.correct[0] === side);
      if (q) give(q.number, `${side ? tf.length - yes : yes} of the ${tf.length} true/false statements in this catalogue are ${side ? "false" : "true"}. This is one of them.`);
    }
    return facts;
  }

  // Average points for ticking every option in a multiple-choice question.
  function tickAll(questions) {
    const mc = questions.filter(q => q.type === "MC");
    return mc.length ? (mc.reduce((s, q) => s + Math.max(0, 2 * q.correct.length - q.options.length), 0) / mc.length).toFixed(1) : null;
  }
  window.Facts = { find, tickAll };
})();

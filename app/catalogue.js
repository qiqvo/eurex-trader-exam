// Reads the question catalogue (PDF) in the browser and turns it into questions.
//
// The PDF has a text layer, but the parts that matter most are small pictures: a circle or a square in
// front of each answer, and a tick in the left column next to each correct one. So every answer is
// matched with its pictures by position on the page.
"use strict";
(() => {
  const HEADER = 98;        // page header ends here (points from the top)
  const LEFT_COLUMN = 100;  // numbers and ticks are left of this
  const ANSWER = 140;       // answer text starts right of this, question text left of it
  const LINE = 14;          // lines closer than this belong to the same answer

  const joinLines = lines => lines.reduce((s, t) => !s ? t : /\S-$/.test(s) ? s + t : s + " " + t, "");
  // Lines closer than LINE form one block: one answer, or the text of one question.
  function blocksOf(lines) {
    const blocks = [];
    for (const l of lines) {
      const b = blocks.at(-1);
      if (b && l.y - b.at(-1).y < LINE) b.push(l); else blocks.push([l]);
    }
    return blocks;
  }

  // Same words, same id: spaces, hyphens and punctuation do not matter. Used to find the study note.
  function idOf(q) {
    const s = [q.question, ...q.options, q.correct.join()].join("|").toLowerCase().replace(/[^\p{L}\p{N}|]/gu, "");
    let a = 0xdeadbeef, b = 0x41c6ce57;
    for (const ch of s) {
      const c = ch.codePointAt(0);
      a = Math.imul(a ^ c, 2654435761); b = Math.imul(b ^ c, 1597334677);
    }
    a = Math.imul(a ^ (a >>> 16), 2246822507) ^ Math.imul(b ^ (b >>> 13), 3266489909);
    b = Math.imul(b ^ (b >>> 16), 2246822507) ^ Math.imul(a ^ (a >>> 13), 3266489909);
    return (4294967296 * (2097151 & b) + (a >>> 0)).toString(36);
  }

  function linesOf(items, height) {
    const words = items.filter(i => i.str.trim()).map(i => ({
      x: i.transform[4], y: height - i.transform[5] - i.height / 2, right: i.transform[4] + i.width, size: i.height, t: i.str
    })).sort((p, q) => p.y - q.y || p.x - q.x);
    const lines = [];
    for (const w of words) {
      const l = lines.at(-1);
      if (l && Math.abs(l.y - w.y) < 4) l.w.push(w); else lines.push({ y: w.y, w: [w] });
    }
    for (const l of lines) l.w.sort((p, q) => p.x - q.x);
    return lines;
  }
  function textOf(words) {
    let s = "", right = null;
    for (const w of words) {
      if (right != null && w.x - right > w.size * 0.15 && !/\s$/.test(s) && !/^\s/.test(w.t)) s += " ";
      s += w.t; right = w.right;
    }
    return s.replace(/\s+/g, " ").trim();
  }

  async function picturesOf(page, OPS, height) {
    const list = await page.getOperatorList();
    const mul = (m, n) => [m[0] * n[0] + m[2] * n[1], m[1] * n[0] + m[3] * n[1], m[0] * n[2] + m[2] * n[3], m[1] * n[2] + m[3] * n[3], m[0] * n[4] + m[2] * n[5] + m[4], m[1] * n[4] + m[3] * n[5] + m[5]];
    const stack = [], out = [];
    let m = [1, 0, 0, 1, 0, 0];
    list.fnArray.forEach((fn, i) => {
      const a = list.argsArray[i];
      if (fn === OPS.save) stack.push(m);
      else if (fn === OPS.restore) m = stack.pop() || m;
      else if (fn === OPS.transform) m = mul(m, a);
      else if (fn === OPS.paintImageXObject) {
        const w = Math.hypot(m[0], m[1]), h = Math.hypot(m[2], m[3]);
        out.push({ id: a[0], x: m[4], y: height - m[5] - h / 2, top: height - m[5] - h, w, h });
      }
    });
    return out;
  }
  const pixels = (page, id) => new Promise(done => (id.startsWith("g_") ? page.commonObjs : page.objs).get(id, done));
  async function canvasOf(page, id) {
    const img = await pixels(page, id), c = document.createElement("canvas");
    c.width = img.width; c.height = img.height;
    const g = c.getContext("2d", { willReadFrequently: true });
    if (img.bitmap) g.drawImage(img.bitmap, 0, 0);
    else {
      const px = g.createImageData(img.width, img.height), n = img.width * img.height, step = img.data.length / n;
      if (step !== 3 && step !== 4) throw new Error("picture format");
      for (let i = 0; i < n; i++) {
        px.data.set(img.data.subarray(i * step, i * step + 3), i * 4);
        px.data[i * 4 + 3] = step === 4 ? img.data[i * 4 + 3] : 255;
      }
      g.putImageData(px, 0, 0);
    }
    return c;
  }
  function pictureUrl(c) {
    const s = document.createElement("canvas"), g = s.getContext("2d");
    s.width = c.width; s.height = c.height;
    g.fillStyle = "#fff"; g.fillRect(0, 0, s.width, s.height); g.drawImage(c, 0, 0);
    return s.toDataURL("image/jpeg", 0.9);
  }
  // From the centre, the outline of a square is further away diagonally than sideways. A circle's is not.
  function isSquare(c) {
    const n = 48, s = document.createElement("canvas");
    s.width = s.height = n;
    const g = s.getContext("2d", { willReadFrequently: true });
    g.fillStyle = "#fff"; g.fillRect(0, 0, n, n); g.drawImage(c, 0, 0, n, n);
    const d = g.getImageData(0, 0, n, n).data;
    const reach = (dx, dy) => {
      const len = Math.hypot(dx, dy);
      for (let r = n; r > 0; r -= 0.5) {
        const x = Math.round((n - 1) / 2 + dx / len * r), y = Math.round((n - 1) / 2 + dy / len * r);
        if (x >= 0 && y >= 0 && x < n && y < n && d[(y * n + x) * 4] < 128) return r;
      }
      return 0;
    };
    const sum = list => list.reduce((s, [x, y]) => s + reach(x, y), 0);
    return sum([[1, 1], [-1, 1], [1, -1], [-1, -1]]) > 1.2 * sum([[1, 0], [-1, 0], [0, 1], [0, -1]]);
  }

  async function read(data, onprogress = () => {}) {
    const lib = window.pdfjsLib;
    let doc;
    try {
      doc = await lib.getDocument({ data, isEvalSupported: false, useSystemFonts: false, disableFontFace: true, isOffscreenCanvasSupported: false, useWasm: false, verbosity: 0 }).promise;
    } catch (e) { throw new Error("This file could not be opened as a PDF."); }
    const questions = [], skipped = [], square = new Map();
    let chapter = null, section = null, front = "", version = "", date = "";

    for (let n = 1; n <= doc.numPages; n++) {
      onprogress(n, doc.numPages);
      const page = await doc.getPage(n), height = page.getViewport({ scale: 1 }).height;
      const lines = linesOf((await page.getTextContent()).items, height);
      if (n === 1) {
        front = lines.map(l => textOf(l.w)).join(" ").replace(/\s+/g, " ").trim();
        date = (front.match(/\b\d{2}\.\d{2}\.\d{4}\b/) || [""])[0];
      }
      if (n === 2) {
        const head = lines.filter(l => l.y < HEADER).map(l => textOf(l.w)).join(" ");
        version = (head.match(/\bVersion (\d+(?:\.\d+)?)\b/i) || [])[1] || (head.match(/\b\d+\.\d+(?!\.)\b/) || [""])[0];
      }
      const pics = await picturesOf(page, lib.OPS, height);
      const boxes = pics.filter(p => p.w < 60 && p.x >= LEFT_COLUMN).sort((p, q) => p.y - q.y);
      const ticks = pics.filter(p => p.w < 60 && p.x < LEFT_COLUMN && p.y > HEADER);
      if (!boxes.length) continue;

      const events = [], answerLines = [], textLines = [], numbers = [];
      for (const l of lines.filter(l => l.y > HEADER)) {
        const left = l.w.filter(w => w.x < LEFT_COLUMN), rest = l.w.filter(w => w.x >= LEFT_COLUMN);
        // Headings: chapter "2", section "2.1", and in some catalogues a third level, "2.1.3".
        const all = textOf(l.w), h = all.match(/^(\d)((?:\.\d{1,2})*) +(\D.*)$/), num = textOf(left).match(/^(\d+)\.$/);
        if (h && !num && left.length) { events.push({ y: l.y, kind: h[2] ? "section" : "chapter", id: h[1] + h[2], text: h[3] }); continue; }
        if (num) numbers.push({ y: l.y, number: +num[1] });
        if (!rest.length) continue;
        if (rest[0].x < ANSWER) textLines.push({ y: l.y, text: textOf(rest) });
        else answerLines.push({ y: l.y, text: textOf(rest) });
      }
      // Some catalogues put the number beside the middle of the question text, not its first line.
      // So a question starts at the top of the block of text that its number sits in.
      const textBlocks = blocksOf(textLines);
      for (const m of numbers) {
        const b = textBlocks.find(k => m.y > k[0].y - LINE && m.y < k.at(-1).y + LINE);
        events.push({ y: Math.min(m.y, b ? b[0].y : m.y) - 0.5, kind: "question", number: m.number });
      }
      for (const l of textLines) events.push({ y: l.y, kind: "text", text: l.text });
      // A tick is at the top of its row and the box in the middle, so they are further apart next to a long
      // answer. Each tick belongs to the box nearest to it.
      const ticksAt = new Map();
      for (const t of ticks) {
        const b = boxes.reduce((p, q) => Math.abs(q.y - t.y) < Math.abs(p.y - t.y) ? q : p);
        ticksAt.set(b, (ticksAt.get(b) || 0) + 1);
      }
      const blocks = blocksOf(answerLines);
      for (const b of boxes) {
        if (!square.has(n + b.id)) square.set(n + b.id, isSquare(await canvasOf(page, b.id)));
        const near = blocks.filter(k => Math.abs((k[0].y + k.at(-1).y) / 2 - b.y) < 9);
        events.push({ y: b.y, kind: "answer", text: near.length === 1 ? joinLines(near[0].map(l => l.text)) : null, square: square.get(n + b.id), ticks: ticksAt.get(b) || 0 });
      }
      for (const p of pics.filter(p => p.w >= 60)) events.push({ y: p.top, kind: "picture", url: pictureUrl(await canvasOf(page, p.id)) });

      let q = null;
      for (const e of events.sort((p, r) => p.y - r.y)) {
        if (e.kind === "chapter") chapter = { id: e.id, name: e.text };
        else if (e.kind === "section") section = { id: e.id, name: e.text };
        else if (e.kind === "question") questions.push(q = { number: e.number, page: n, chapter, section, before: [], after: [], picture: null, answers: [] });
        else if (!q) continue;
        else if (e.kind === "text") (q.picture ? q.after : q.before).push(e.text);
        else if (e.kind === "picture") q.picture = e.url;
        else q.answers.push(e);
      }
      page.cleanup();
    }

    const good = [];
    for (const q of questions) {
      const right = q.answers.filter(a => a.ticks).length, square = q.answers.some(a => a.square);
      const sound = q.before.length && q.chapter && q.section && q.answers.length >= 2 && q.answers.every(a => a.text && a.square === square && a.ticks < 2) && right >= 1;
      if (!sound) { skipped.push(q.number); continue; }
      // The ticks count, not the symbols: a question with circles but more than one tick is multiple choice.
      const multi = square || right > 1;
      const r = {
        number: q.number, page: q.page, chapter: q.chapter.id, chapterName: q.chapter.name, section: `${q.section.id} ${q.section.name}`,
        type: multi ? "MC" : q.answers.length === 2 ? "TF" : "SC",
        question: joinLines(q.before), options: q.answers.map(a => a.text), correct: q.answers.flatMap((a, i) => a.ticks ? [i] : [])
      };
      if (q.picture) r.picture = q.picture;
      if (q.after.length) r.note = joinLines(q.after);
      r.id = idOf(r);
      good.push(r);
    }
    if (!good.length) throw new Error("No questions were found in this PDF. Is it the question catalogue?");
    return { version, date, title: front, questions: good, skipped };
  }
  window.Catalogue = { read, idOf };
})();

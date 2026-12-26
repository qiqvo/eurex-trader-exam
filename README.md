# Eurex trader exam

Practise for the Eurex trader exam or the FWB trader exam (Frankfurt Stock Exchange) in your browser, using your own copy of the official question catalogue.

**The questions are not included.** They belong to Deutsche Börse AG, so you add the PDF yourself. The app reads it on your computer and uploads nothing.

## Quick start

You need [Python](https://www.python.org/downloads/) 3.7 or newer and a current browser.

1. Download or clone this project.
2. Get the question catalogue for your exam ("Questions and answers", a PDF):
   - Eurex: from the [Eurex website](https://www.eurex.com/ex-en/trade/exchange-membership/trader-admission)
   - FWB: from the [Deutsche Börse Cash Market website](https://www.cashmarket.deutsche-boerse.com/cash-en/trading/admission-to-trading/Trader-Admission)
3. Put the PDF into the `pdfs` folder. Any file name works, and you can add both.
4. Start the app from the project folder:

   ```
   python3 start.py
   ```

   On Windows, use `py start.py`.

Your browser opens the app. To stop it, press Ctrl+C in the terminal.

No Python? Open `app/index.html` in your browser and choose the PDF there.

## What it does

- **Two exams:** choose Eurex or FWB at the top left. Each has its own questions, exam rules, study notes and progress.
- **Study mode:** answer a question, check it, and see which answers are right. Practise everything, one section, or only the questions you got wrong, in the original or a random order.
- **Test exam:** random questions with the time limit, question mix, points and 75% pass mark of the real exam. That is 35 questions in 20 minutes for Eurex and 50 questions in 30 minutes for FWB. You can review every question afterwards.
- **Study notes:** what the terms mean, why the answer is right, and often an example.
- **Fun facts:** patterns in the questions, such as words that usually mark a wrong answer. The app counts them in your PDF, so they fit the version you use.
- **Progress:** saved in your browser.

## Which catalogues work

| Exam | Catalogue | Questions | Study notes |
|---|---|---|---|
| Eurex | English, version 5.4 (exams from 23.03.2026) | 105 of 105 | 105 |
| Eurex | German, version 5.4 (exams from 23.03.2026) | 105 of 105 | 105, in English |
| Eurex | English, version 5.3 (exams from 03.03.2025) | 105 of 105 | 86 |
| FWB | English, version 18 (exams from 23.03.2026) | 150 of 150 | 150 |
| FWB | German, version 18 (exams from 23.03.2026) | 150 of 150 | 150, in English |

Other versions with the same layout should work too, as long as the PDF contains real text. The app cannot read a catalogue whose pages are pictures.

If you put several catalogues for the same exam into the folder, you can switch between them at the top right. A study note only appears when its question is the same as in the version the notes were written for: 5.4 for Eurex, 18 for FWB.

## Please note

- The study notes are written by AI. They were checked against the public Eurex and FWB rulebooks, but they can contain mistakes. For the exam, the official catalogue counts.
- Do not add the catalogue or its questions to this repository, a fork or a pull request. Git ignores PDFs here for that reason.
- This is an independent project. It is not affiliated with or endorsed by Eurex, the Frankfurt Stock Exchange or Deutsche Börse AG. Eurex® and FWB® are registered trademarks of Deutsche Börse AG or another company of Deutsche Börse Group.

## How it works

The PDF marks the correct answers with small pictures, not with text. `app/catalogue.js` matches each answer with its circle or square and its tick by their position on the page. Study notes in `app/notes.js` (Eurex) and `app/notes-fwb.js` (FWB) are stored under a checksum of the question, so the repository does not contain the question itself. The rules of both exams are in `EXAMS` at the top of `app/app.js`.

There is nothing to build or install. PDFs are read with [PDF.js](https://mozilla.github.io/pdf.js/) 6.5.438, which is included in `app/vendor`.

## Licence

[MIT No Attribution](LICENSE.md): do whatever you like with it, no credit needed. PDF.js has its own licence, [Apache 2.0](app/vendor/pdf.js-LICENSE.txt).

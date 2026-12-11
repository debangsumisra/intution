# Intuition: Puzzles & Aptitude Practice

A practice platform for the **logic puzzles, brainteasers, lateral-thinking riddles and quantitative aptitude questions** that software companies ask in interviews and online assessments.

No installation and no build step. Open `index.html` in a browser.

## Features

- **134 questions in 12 topics**, each with a hint and a step-by-step solution
  - Reasoning: Logic Puzzles · Lateral Thinking · Analytical Reasoning · Series & Patterns
  - Quant: Probability · Permutations & Combinations · Number System · Percentages/Profit/Interest · Time, Speed & Distance · Time & Work · Ratio/Averages/Ages · Clocks & Calendars
- **Practice mode**: filter by topic, difficulty, unsolved, mistakes or bookmarks, with an optional shuffle. Each question has its own timer, and every topic has a key-ideas / formula panel.
- **Mock tests**: timed, random sets (mixed, quant only, reasoning only, or one topic), with a question palette and full review at the end.
- **Puzzle of the day**, a **day streak**, and a **Progress** page with accuracy per topic, your weakest areas and test history.
- Keyboard shortcuts: `1`–`4` pick an option, `Enter` submit / next, `H` hint, `←` `→` move between questions.
- Progress is saved in your browser (`localStorage`). There is no account or server.

## Run locally

Double-click `index.html`, or serve the folder:

```bash
python -m http.server 8000   # then open http://localhost:8000
```

## Host it free on GitHub Pages

Repo → **Settings → Pages** → Source: *Deploy from a branch* → Branch `main`, folder `/ (root)` → Save.
The site will be live at `https://<username>.github.io/<repo>/`.

## Adding questions

Everything is in `js/questions.js`. Add an object to `QUESTIONS`:

```js
{ id: "lg21", cat: "logic", diff: "medium", type: "mcq",      // or type: "num"
  q: "Question text",
  options: ["A", "B", "C", "D"],   // mcq only
  answer: 2,                        // mcq: index of the correct option; num: the number
  hint: "A nudge, not the answer",
  sol: "Full explanation" }
```

`cat` must be one of the ids in `CATEGORIES`. Ids must be unique.

## Project structure

```
index.html          page shell
css/style.css       styles
js/questions.js     categories, concept notes, question bank
js/app.js           routing, practice, mock tests, progress
```

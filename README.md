# CAPTCHA of Nonsense

An intentionally useless offline CAPTCHA. It asks five absurd emoji questions, runs them through a tiny pretend-AI scoring system, and estimates whether you are a human, a toaster, or possibly a wizard.

## Run

Open `index.html` in any modern browser. There is no build step, dependency, account, network request, tracking, or API key.

## Features

- Five rotating nonsense challenges with a recap of verified, inconclusive and skipped answers after each set
- An ongoing score across sets until you choose **Reset experiment**. The meter stops at 4% and 99%. The points underneath keep counting and show the latest change.
- **Undo skip** restores the previous question, selection, score and recap, even on question five. It expires as soon as you choose another answer, skip again or reset.
- Expand the last set to review each decision, score change, model pick and explanation. Closing the page clears everything.
- Single-select answer group exposed as a keyboard-navigable radio group
- A completely unscientific humanity meter
- Responsive layout and live result announcements
- Protection against accidental double-clicks and double-taps on Verify or Skip. Keyboard controls remain available immediately.
- All content generated locally in the browser

## Layout

- `index.html` — markup and the two script tags
- `scoring-jokes.js` — the challenge set and the pure scoring rules, also read by the tests
- `app.js` — DOM wiring and event handlers
- `style.css` — all styling
- `tests/scoring.test.mjs` — scoring checks across all 16,807 possible sets
- `tests/browser.cjs` — Chrome interaction and layout checks at 320, 768 and 1280 pixels

## Check

```powershell
npm run check
```

Parses both scripts without executing them. It is the same check the CI workflow runs before the tests.

## Test

```powershell
npm test
```

Runs the Node tests without installing dependencies. On Linux GitHub Actions the command also runs Chrome. Set `CHROME_BIN` to your local Chrome or Chromium executable to include the same browser checks.

## License

MIT. See `LICENSE`.

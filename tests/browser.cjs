// Run a throwaway copy of the real static page in Chrome. No npm dependencies.
'use strict';

const { spawnSync } = require('node:child_process');
const { copyFileSync, mkdtempSync, readFileSync, rmSync, writeFileSync } = require('node:fs');
const { tmpdir } = require('node:os');
const { join } = require('node:path');
const { pathToFileURL } = require('node:url');

const chrome = process.env.CHROME_BIN ||
  (process.env.GITHUB_ACTIONS && process.platform === 'linux' ? 'google-chrome' : '');
if (!chrome) {
  console.log('Browser tests skipped. Set CHROME_BIN to a Chrome or Chromium executable to run them.');
  process.exit(0);
}

function exercise() {
  const $ = (selector) => {
    const element = document.querySelector(selector);
    if (!element) throw new Error('Missing element ' + selector);
    return element;
  };
  const click = (selector) => $(selector).click();
  const enter = (selector, value, event = 'input') => {
    const el = $(selector);
    el.value = value;
    el.dispatchEvent(new Event(event, { bubbles: true }));
  };
  let passed = 0;
  const check = (ok, message) => {
    if (!ok) throw new Error('Check ' + (passed + 1) + ' failed. ' + message);
    passed++;
  };
  const grid = $('#answer-grid');
  const selected = () => grid.querySelector('[aria-checked=true]');
  const pick = i => grid.children[i].click();
  const correct = i => pick(window.NonsenseScoring.challenges[i].preferred);
  const next = () => click('#verify');
  const skip = () => click('#skip');
  const undo = () => click('#undo');
  const step = () => Number($('#round-label').textContent.slice(5, 7));
  const score = () => $('#points').textContent;
  const recap = () => $('#recap').textContent;
  const key = (el, code) => el.dispatchEvent(new KeyboardEvent('keydown', { key: code, cancelable: true }));
  const pointer = (el, n, touch = false) => {
    el.dispatchEvent(new PointerEvent('pointerdown', { pointerType: touch ? 'touch' : 'mouse' }));
    el.dispatchEvent(new MouseEvent('click', { detail: n }));
  };
  check($('#verify').disabled && $('#undo').hidden && $('#review').hidden, 'empty experiment');
  check(!key(grid.firstElementChild, 'End') && selected() === grid.lastElementChild, 'End selects last');
  check(!key(selected(), 'ArrowRight') && selected() === grid.firstElementChild, 'arrows wrap');
  key(selected(), 'ArrowLeft');
  key(selected(), 'Home');
  check(document.activeElement === grid.firstElementChild, 'Home focuses first answer');
  pointer($('#skip'), 1);
  pointer($('#skip'), 2);
  check(step() === 2 && score() === 'Score 48 (-2)', 'double-click skips only one question');
  undo();
  check(step() === 1 && selected() === grid.firstElementChild && document.activeElement === selected(), 'restore index zero and focus');
  check(score() === 'Score 50' && !$('#verify').disabled && $('#undo').hidden, 'undo restores score and verify');
  correct(0);
  pointer($('#verify'), 1, true);
  pointer($('#verify'), 1, true);
  check(step() === 1 && $('#skip').disabled && score() === 'Score 61 (+11)', 'two touch clicks cannot advance');
  next();
  check(step() === 2 && $('#verify').disabled, 'keyboard advance after touch');
  skip();
  pick(0);
  check($('#undo').hidden, 'new selection expires undo');
  undo();
  check(step() === 3 && selected() === grid.firstElementChild, 'expired undo is inert');
  next();
  next();
  skip();
  skip();
  check(step() === 1 && recap().includes('1 verified · 1 inconclusive · 3 skipped'), 'mixed set recap');
  check(!$('#review').hidden && $('#decisions').children.length === 5, 'five explanations');
  check($('#decisions').children[2].textContent.includes('cat (-4) · Model pick: potato'), 'first option is a real pick');
  check($('#decisions').children[1].textContent.includes('Skipped (-2)'), 'skip reason');
  undo();
  check(step() === 5 && $('#review').hidden && !recap() && score() === 'Score 53 (-2)', 'undo first rollover');
  check(!selected() && document.activeElement === $('#challenge-title'), 'restore unselected question');
  correct(4);
  next();
  next();
  check(recap().includes('2 verified · 1 inconclusive · 2 skipped') && score() === 'Score 64 (+11)', 'finish corrected set');
  click('summary');
  const previous = $('#decisions').textContent;
  check($('#review').open, 'review opens');
  for (let i = 0; i < 4; i++) {
    correct(i);
    next();
    next();
  }
  pick(4);
  skip();
  check(recap().includes('4 verified') && $('#meter-value').textContent === '99%', 'second set, capped display');
  check(score().startsWith('Score 106 (-2)') && score().includes('4–99%'), 'raw points keep moving');
  undo();
  check($('#decisions').textContent === previous && $('#review').open, 'restore previous open recap');
  check(step() === 5 && selected() === grid.children[4] && score().startsWith('Score 108 (+11)'), 'recover fifth selection and previous delta');
  next();
  next();
  check(recap().includes('4 verified · 1 inconclusive · 0 skipped'), 'undo does not double-count');
  pointer($('#skip'), 1, true);
  pointer($('#skip'), 1, true);
  check(step() === 2, 'touch skip is guarded');
  skip();
  check(step() === 3, 'keyboard skip after touch');
  undo();
  check(step() === 2 && $('#undo').hidden, 'only newest skip can be undone');
  click('#reset');
  check(step() === 1 && !recap() && !$('#decisions').children.length && score() === 'Score 50', 'reset all');
  for (let i = 0; i < 30; i++) skip();
  check(score().startsWith('Score -10 (-2)') && $('#meter-value').textContent === '4%', 'floor does not erase raw score');
  click('summary');
  check(document.documentElement.scrollWidth <= document.documentElement.clientWidth, 'expanded recap fits');
  click('#reset');
  undo();
  check($('#review').hidden && $('#undo').hidden && score() === 'Score 50', 'reset discards undo');
  return passed;
}

function report() {
  try {
    const n = exercise();
    const root = document.documentElement;
    if (root.scrollWidth > root.clientWidth + 1) {
      throw new Error('Page overflow. Width ' + root.clientWidth + ' content ' + root.scrollWidth);
    }
    if (window.firstPageError) throw new Error(window.firstPageError);
    window.parent.document.body.textContent = 'Checks passed ' + n + ' at ' + window.innerWidth;
  } catch (err) {
    window.parent.document.body.textContent = 'Check failure ' + encodeURIComponent(err.stack || err.message);
  }
}

const root = join(__dirname, '..');
const temp = mkdtempSync(join(tmpdir(), 'static-ui-'));
try {
  for (const file of ["scoring-jokes.js","app.js","style.css"]) {
    copyFileSync(join(root, file), join(temp, file));
  }
  const entry = join(temp, 'index.html');
  const html = readFileSync(join(root, 'index.html'), 'utf8')
    .replace('<head>', () => '<head><script>addEventListener("error", e => { window.firstPageError ||= e.message || "Script error"; });</script>')
    .replace('</body>', () => '<script>' + exercise + '\nwindow.addEventListener(\'load\', ' + report + ', { once: true });</script></body>');
  for (const width of [320,768,1280]) {
    // A desktop Chrome window may silently clamp 320px to 500px. A same-origin
    // inline frame gives the page the requested CSS viewport, even on a laptop.
    const escaped = html.replaceAll('&', '&amp;').replaceAll('"', '&quot;').replaceAll('<', '&lt;');
    const frame = '<!doctype html><meta charset="utf-8"><body><iframe width="' +
      width + '" height="900" srcdoc="' + escaped + '"></iframe></body>';
    writeFileSync(entry, width < 500 ? frame : html);
    const result = spawnSync(chrome, [
      '--headless', '--window-size=' + width + ',900', '--no-first-run', '--disable-background-networking', '--disable-sync',
      '--user-data-dir=' + join(temp, 'profile-' + width), '--dump-dom', pathToFileURL(entry).href,
    ], { encoding: 'utf8', timeout: 45000, maxBuffer: 8 * 1024 * 1024 });
    if (result.error) throw result.error;
    if (result.status !== 0) throw new Error('Chrome exited early. ' + result.stderr.slice(-800));
    const output = result.stdout.match(/<body[^>]*>Checks passed (\d+) at (\d+)\s*<\/body>/);
    if (!output) {
      const error = result.stdout.match(/<body[^>]*>Check failure ([^<]*)<\/body>/);
      throw new Error(error ? decodeURIComponent(error[1].trim()) : 'No test result from Chrome');
    }
    if (Number(output[2]) !== width) {
      throw new Error('Expected viewport ' + width + 'px but got ' + output[2] + 'px');
    }
    console.log('Browser checks passed ' + output[1] + ' at ' + output[2] + 'px');
  }
} finally {
  rmSync(temp, { recursive: true, force: true, maxRetries: 3 });
}

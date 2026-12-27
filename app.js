(() => {
  "use strict";

  const {
    challenges,
    START_HUMANITY,
    repeatActivation,
    nextRound,
    summarizeRound,
    reviewRound,
    METER_MIN,
    METER_MAX,
    isApproved,
    applyAnswer,
    applySkip,
    meterValue,
    preferredLabel
  } = globalThis.NonsenseScoring;

  const ANSWER_HEADLINE = "Awaiting a suspiciously human decision.";
  const ANSWER_COPY = "Accuracy is optional. Commitment is mandatory.";
  const RECORDED_HEADLINE = "Choice recorded. The machine is pretending to think.";
  const RECORDED_COPY = "Press verify when your answer feels unnecessarily final.";

  const grid = document.querySelector("#answer-grid");
  const title = document.querySelector("#challenge-title");
  const note = document.querySelector("#challenge-note");
  const verify = document.querySelector("#verify");
  const result = document.querySelector("#result");
  const roundLabel = document.querySelector("#round-label");
  const scoreLabel = document.querySelector("#score-label");
  const meterNumber = document.querySelector("#meter-value");
  const meterFill = document.querySelector("#meter-fill");
  const skip = document.querySelector("#skip");
  let round = 0;
  let humanity = START_HUMANITY;
  let selected = null;
  let locked = false;
  const choices = [];
  const recap = document.querySelector("#recap");

  const undo = document.querySelector("#undo");
  const review = document.querySelector("#review");
  const decisions = document.querySelector("#decisions");
  const points = document.querySelector("#points");
  let lastSet = [];
  let lastDelta = 0;
  let beforeSkip = null;

  function signed(n) {
    return n > 0 ? "+" + n : String(n);
  }

  function showLastSet(open = false) {
    recap.textContent = "";
    decisions.replaceChildren();
    review.hidden = lastSet.length === 0;
    review.open = open && !review.hidden;
    if (review.hidden) return;
    const { verified, inconclusive, skipped } = summarizeRound(lastSet);
    recap.textContent = `Last set · ${verified} verified · ${inconclusive} inconclusive · ${skipped} skipped`;
    for (const item of reviewRound(lastSet)) {
      const row = document.createElement("li");
      const question = document.createElement("strong");
      const answer = document.createElement("span");
      question.textContent = item.question;
      answer.textContent = `${item.pick} (${signed(item.delta)}) · Model pick: ${item.preferred}`;
      row.append(question, answer, item.reason);
      decisions.append(row);
    }
  }

  function record(choice, score) {
    lastDelta = score - humanity;
    humanity = score;
    updateMeter();
    choices.push(choice);
    if (choices.length !== challenges.length) return;
    lastSet = choices.splice(0);
    showLastSet();
  }

  function discardUndo() {
    beforeSkip = null;
    undo.hidden = true;
  }

  function setResult(headline, detail, passed = false) {
    result.replaceChildren();
    const strong = document.createElement("strong");
    const span = document.createElement("span");
    strong.textContent = headline;
    span.textContent = detail;
    result.append(strong, span);
    result.classList.toggle("pass", passed);
  }

  function updateMeter() {
    const value = meterValue(humanity);
    scoreLabel.textContent = `HUMANITY: ${value}%`;
    meterNumber.textContent = `${value}%`;
    meterFill.style.width = `${value}%`;
    const change = lastDelta ? ` (${signed(lastDelta)})` : "";
    const limit = humanity === value ? "" : ` · Meter limited to ${METER_MIN}–${METER_MAX}%`;
    points.textContent = `Score ${humanity}${change}${limit}`;
  }

  function paintSelection(index) {
    [...grid.children].forEach((item, itemIndex) => {
      const active = itemIndex === index;
      item.classList.toggle("selected", active);
      item.setAttribute("aria-checked", String(active));
      item.tabIndex = active ? 0 : -1;
    });
  }

  function choose(index, focusChosen = false) {
    if (locked) return;
    discardUndo();
    selected = index;
    paintSelection(index);
    if (focusChosen) grid.children[index].focus();
    verify.disabled = false;
    setResult(RECORDED_HEADLINE, RECORDED_COPY);
  }

  function onAnswerKeydown(event) {
    if (locked) return;
    const keys = ["ArrowRight", "ArrowDown", "ArrowLeft", "ArrowUp", "Home", "End"];
    if (keys.indexOf(event.key) === -1) return;
    event.preventDefault();
    const current = Number(event.currentTarget.dataset.index);
    const last = grid.children.length - 1;
    let target = current;
    if (event.key === "ArrowRight" || event.key === "ArrowDown") target = current === last ? 0 : current + 1;
    else if (event.key === "ArrowLeft" || event.key === "ArrowUp") target = current === 0 ? last : current - 1;
    else if (event.key === "Home") target = 0;
    else if (event.key === "End") target = last;
    choose(target, true);
  }

  function createAnswer([emoji, label], index) {
    const button = document.createElement("button");
    const icon = document.createElement("span");
    const text = document.createElement("span");
    button.type = "button";
    button.className = "answer";
    button.dataset.index = String(index);
    button.setAttribute("role", "radio");
    button.setAttribute("aria-checked", "false");
    button.tabIndex = -1;
    icon.className = "emoji";
    icon.setAttribute("aria-hidden", "true");
    icon.textContent = emoji;
    text.className = "label";
    text.textContent = label;
    button.append(icon, text);
    button.addEventListener("click", () => choose(index));
    button.addEventListener("keydown", onAnswerKeydown);
    return button;
  }

  function renderChallenge() {
    const challenge = challenges[round];
    selected = null;
    locked = false;
    title.textContent = challenge.question;
    note.textContent = challenge.note;
    roundLabel.textContent = `TEST ${String(round + 1).padStart(2, "0")} / ${String(challenges.length).padStart(2, "0")}`;
    verify.disabled = true;
    skip.disabled = false;
    verify.textContent = "VERIFY MY HUMANITY";
    grid.replaceChildren();

    challenge.answers.forEach((answer, index) => {
      grid.append(createAnswer(answer, index));
    });
    if (grid.children.length > 0) grid.children[0].tabIndex = 0;

    setResult(ANSWER_HEADLINE, ANSWER_COPY);
  }

  function advance() {
    round = nextRound(round, challenges.length);
    renderChallenge();
    title.focus();
  }

  function repeatGuard(button) {
    let touch = false;
    let lastTap = -Infinity;
    // WebKit can report a touch as a mouse click after a touch pointerdown.
    button.addEventListener("pointerdown", (event) => {
      touch = event.pointerType === "touch";
    });
    button.addEventListener("keydown", (event) => {
      if (event.key === "Enter" && event.repeat) event.preventDefault();
    });
    return (event) => {
      const tapped = touch || event.pointerType === "touch";
      touch = false;
      if (repeatActivation(event.detail, tapped, event.timeStamp - lastTap)) return true;
      lastTap = tapped && event.detail ? event.timeStamp : -Infinity;
      return false;
    };
  }

  const repeatedVerify = repeatGuard(verify);
  const repeatedSkip = repeatGuard(skip);

  verify.addEventListener("click", (event) => {
    if (selected === null) return;
    const repeated = repeatedVerify(event);
    if (locked) {
      // The second click of a double-click still belongs to the submission.
      if (repeated) return;
      advance();
      return;
    }
    locked = true;
    const challenge = challenges[round];
    const approved = isApproved(challenge, selected);
    record(selected, applyAnswer(humanity, approved));
    [...grid.children].forEach((item) => {
      item.disabled = true;
    });
    skip.disabled = true;
    verify.textContent = round === challenges.length - 1 ? "LOOP THE EXPERIMENT" : "NEXT NONSENSE TEST";
    setResult(
      approved ? "VERIFIED: suspiciously human." : "INCONCLUSIVE: possibly a very thoughtful appliance.",
      approved ? challenge.reason : `The model preferred ${preferredLabel(challenge)}. ${challenge.reason}`,
      approved
    );
  });

  skip.addEventListener("click", (event) => {
    if (locked || repeatedSkip(event)) return;
    // Keep a single snapshot, including a possible rollover into a new set.
    beforeSkip = { round, humanity, lastDelta, selected, choices: choices.slice(), lastSet, open: review.open };
    undo.hidden = false;
    record(null, applySkip(humanity));
    advance();
    setResult("Question safely exorcised.", "Skipping is a deeply human response to bad metrics.", true);
  });

  undo.addEventListener("click", () => {
    if (!beforeSkip) return;
    const saved = beforeSkip;
    discardUndo();
    round = saved.round;
    humanity = saved.humanity;
    lastDelta = saved.lastDelta;
    lastSet = saved.lastSet;
    choices.splice(0, choices.length, ...saved.choices);
    showLastSet(saved.open);
    updateMeter();
    renderChallenge();
    if (saved.selected === null) title.focus();
    else choose(saved.selected, true);
    setResult("Skip undone.", saved.selected === null ? ANSWER_COPY : RECORDED_COPY);
  });

  document.querySelector("#reset").addEventListener("click", () => {
    round = 0;
    discardUndo();
    choices.length = 0;
    lastSet = [];
    lastDelta = 0;
    showLastSet();
    humanity = START_HUMANITY;
    updateMeter();
    renderChallenge();
    title.focus();
  });

  title.tabIndex = -1;
  updateMeter();
  renderChallenge();
})();

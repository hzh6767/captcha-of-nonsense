import test from "node:test";
import assert from "node:assert/strict";

import "../scoring-jokes.js";

const {
  challenges,
  START_HUMANITY,
  PASS_DELTA,
  FAIL_DELTA,
  SKIP_DELTA,
  METER_MIN,
  METER_MAX,
  repeatActivation,
  nextRound,
  summarizeRound,
  isApproved,
  applyAnswer,
  applySkip,
  meterValue,
  preferredLabel,
  visibleAnswers
} = globalThis.NonsenseScoring;

test("challenge set is well formed", () => {
  assert.equal(challenges.length, 5);
  for (const challenge of challenges) {
    assert.equal(typeof challenge.question, "string");
    assert.ok(challenge.question.length > 0);
    assert.equal(typeof challenge.note, "string");
    assert.equal(typeof challenge.reason, "string");
    assert.ok(challenge.reason.length > 0);
    assert.equal(challenge.answers.length, 6);
    for (const answer of challenge.answers) {
      assert.equal(answer.length, 2);
      assert.equal(typeof answer[0], "string");
      assert.equal(typeof answer[1], "string");
      assert.ok(answer[1].length > 0);
    }
  }
});

test("every preferred index actually points at an answer", () => {
  for (const challenge of challenges) {
    assert.ok(Number.isInteger(challenge.preferred));
    assert.ok(challenge.preferred >= 0);
    assert.ok(challenge.preferred < challenge.answers.length);
  }
});

test("nextRound wraps around the challenge list", () => {
  assert.equal(nextRound(0, 5), 1);
  assert.equal(nextRound(3, 5), 4);
  assert.equal(nextRound(4, 5), 0);
});

test("isApproved matches the preferred index only", () => {
  for (const challenge of challenges) {
    for (let index = 0; index < challenge.answers.length; index += 1) {
      assert.equal(isApproved(challenge, index), index === challenge.preferred);
    }
  }
});

test("applyAnswer adds 11 on a hit and subtracts 4 on a miss", () => {
  assert.equal(PASS_DELTA, 11);
  assert.equal(FAIL_DELTA, -4);
  assert.equal(applyAnswer(50, true), 61);
  assert.equal(applyAnswer(50, false), 46);
  assert.equal(applyAnswer(applyAnswer(50, true), true), 72);
  assert.equal(applyAnswer(START_HUMANITY, false), 46);
});

test("applySkip subtracts 2", () => {
  assert.equal(SKIP_DELTA, -2);
  assert.equal(applySkip(50), 48);
});

test("meterValue clamps the display to the 4-99 window", () => {
  assert.equal(METER_MIN, 4);
  assert.equal(METER_MAX, 99);
  assert.equal(meterValue(50), 50);
  assert.equal(meterValue(3), 4);
  assert.equal(meterValue(-120), 4);
  assert.equal(meterValue(140), 99);
  assert.equal(meterValue(99), 99);
  assert.equal(meterValue(100), 99);
});

test("looping the experiment keeps the display pinned without throwing", () => {
  let score = START_HUMANITY;
  for (let index = 0; index < 20; index += 1) score = applyAnswer(score, true);
  assert.equal(score, 270);
  assert.equal(meterValue(score), 99);
  for (let index = 0; index < 60; index += 1) score = applySkip(score);
  assert.equal(score, 150);
  assert.equal(meterValue(score), 99);
  assert.equal(meterValue(-200), 4);
});

test("preferredLabel names the expected answer and never throws on bad data", () => {
  assert.equal(preferredLabel(challenges[0]), "office fern");
  assert.equal(preferredLabel(challenges[1]), "disco ball");
  assert.equal(preferredLabel({ answers: [], preferred: 4 }), "something unknowable");
  assert.equal(preferredLabel({ preferred: 0 }), "something unknowable");
  assert.equal(preferredLabel(undefined), "something unknowable");
});

test("visibleAnswers lists the labels in order", () => {
  assert.deepEqual(visibleAnswers(challenges[0]), [
    "left sock",
    "office fern",
    "small spoon",
    "local duck",
    "ice cube",
    "paperclip"
  ]);
  assert.deepEqual(visibleAnswers(undefined), []);
});

test("every challenge has a distinct question and at least one distractor", () => {
  const questions = new Set(challenges.map((challenge) => challenge.question));
  assert.equal(questions.size, challenges.length);
  for (const challenge of challenges) {
    assert.equal(new Set(challenge.answers.map(([, label]) => label)).size, challenge.answers.length);
    assert.ok(challenge.answers.length > 1);
  }
});

test("a five-question recap separates skipped answers from index zero", () => {
  const answers = [1, null, 0, 2, 3];
  assert.deepEqual(summarizeRound(answers), { verified: 3, inconclusive: 1, skipped: 1 });
  assert.deepEqual(summarizeRound(challenges.map(c => c.preferred)),
    { verified: 5, inconclusive: 0, skipped: 0 });
  assert.deepEqual(summarizeRound(challenges.map(() => null)),
    { verified: 0, inconclusive: 0, skipped: 5 });
});

test("touch double taps never consume a second action even when WebKit reports two single clicks", () => {
  assert.equal(repeatActivation(1, true, Infinity), false);
  assert.equal(repeatActivation(1, true, 90), true);
  assert.equal(repeatActivation(2, true, 299), true);
  assert.equal(repeatActivation(2, true, 300), false);
  assert.equal(repeatActivation(1, true, 650), false);
});

test("mouse double clicks are guarded and keyboard activations remain independent", () => {
  assert.equal(repeatActivation(2, false, Infinity), true);
  assert.equal(repeatActivation(1, false, 20), false);
  assert.equal(repeatActivation(0, true, 20), false);
  assert.equal(repeatActivation(0, false, 10), false);
});

test("all 16,807 five-question paths reconcile the recap and the actual score", () => {
  for (let path = 0; path < 7 ** challenges.length; path++) {
    const choices = challenges.map((_, i) => {
      const n = Math.floor(path / 7 ** i) % 7;
      return n === 6 ? null : n;
    });
    const review = globalThis.NonsenseScoring.reviewRound(choices);
    const { verified, inconclusive, skipped } = summarizeRound(choices);
    assert.equal(review.length, challenges.length);
    assert.equal(review.reduce((sum, row) => sum + row.delta, 0),
      verified * PASS_DELTA + inconclusive * FAIL_DELTA + skipped * SKIP_DELTA);
    review.forEach((row, i) => {
      const c = challenges[i];
      assert.equal(row.pick, choices[i] === null ? "Skipped" : visibleAnswers(c)[choices[i]]);
      assert.equal(row.preferred, preferredLabel(c));
      assert.equal(row.reason, c.reason);
      assert.equal(row.question, c.question);
    });
  }
});

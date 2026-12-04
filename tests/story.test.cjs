const assert = require("node:assert/strict");
const { readFileSync } = require("node:fs");
const { join } = require("node:path");
const { test } = require("node:test");
const { createContext, runInContext } = require("node:vm");

const window = {};
const context = createContext({ window });
for (const file of ["game/day.js", "content/chapters.js", "game/story.js"]) {
  runInContext(readFileSync(join(__dirname, "../src", file), "utf8"), context);
}
const { Day, Story } = window;

function choose(state, ...choices) {
  return choices.reduce((next, choice) => Story.choose(next, choice), state);
}

function firstDays() {
  return choose(Story.start(), "read", "admit", "leave", "sit", "board", "reply", "enter");
}

function finishDay(day) {
  for (let action = 0; action < 20 && !day.finished; action++) {
    day = Day.modal(day) === "story" ? Day.acknowledgeStory(day) : Day.wait(day);
  }
  assert.equal(day.finished, true);
  return day;
}

test("порядок семи глав, переход только после завершения дня и единый черновик", () => {
  let state = Story.start();
  const stages = [state.chapterId];
  state = choose(state, "read", "promise", "leave");
  stages.push(state.chapterId);
  state = choose(state, "sit", "board");
  stages.push(state.chapterId);
  state = choose(state, "draft", "enter");
  stages.push(state.chapterId);
  assert.equal(Story.completeDay(state, Day.start()), state);

  state = Story.completeDay(state, finishDay(Day.serve(Day.start())));
  stages.push(state.chapterId);
  state = choose(state, "answer", "thanks", "return");
  stages.push(state.chapterId);
  assert.equal(Story.settledAction(state, "hand-over"), state);
  state = Story.move(state, "barracks");
  state = Story.settledAction(state, "ledger");
  assert.equal(Story.settledAction(state, "hand-over"), state);
  state = Story.settledAction(Story.move(state, "yard"), "hand-over");
  stages.push(state.chapterId);

  assert.deepEqual(stages, ["callup", "assembly", "train", "first-days", "breakup", "settled", "demobilization"]);
  state = Story.choose(state, "write");
  assert.equal(state.sceneId, "first-draft");
  assert.equal(Story.scene(state).verse.length, 4);
  assert.equal(Story.choose(state, "write"), state);
});

test("победа переносит уважение, а выбор за Мирона применяется один раз", () => {
  const active = Day.startConflict(Day.openDispute(Day.start()));
  const won = Day.playRound(Day.playRound(active, "circle"), "square");
  const breakup = Story.completeDay(firstDays(), finishDay(Day.serve(won)));
  let state = choose(breakup, "answer", "listen", "return");
  assert.equal(Story.respect(state), 1);
  assert.equal(state.settled.time, 18 * 60);
  state = Story.move(state, "recreation");
  assert.equal(state.settled.time, 18 * 60 + 5);
  state = Story.settledAction(state, "miron");
  const named = Story.settledAction(state, "name");
  assert.equal(Story.respect(named), 1);
  state = Story.settledAction(state, "protect");
  assert.equal(Story.respect(state), 2);
  assert.equal(Story.settledAction(state, "protect"), state);
  assert.equal(Story.respect(JSON.parse(JSON.stringify(state))), 2);
});

test("просроченная смена остаётся проходимой без бытового поручения и разговора", () => {
  const breakup = Story.completeDay(firstDays(), finishDay(Day.serve(Day.start())));
  let state = choose(breakup, "answer", "listen", "return");
  for (let step = 0; step < 15; step++) state = Story.settledAction(state, "wait");
  assert.equal(state.settled.time, 19 * 60);
  assert.equal(Story.settledAction(state, "wait"), state);

  state = Story.move(state, "barracks");
  state = Story.settledAction(state, "ledger");
  state = Story.settledAction(Story.move(state, "yard"), "hand-over");
  assert.equal(state.chapterId, "demobilization");
  assert.equal(state.settled.cup, "pending");
  assert.equal(state.settled.mess, "pending");
});

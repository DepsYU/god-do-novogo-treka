const assert = require("node:assert/strict");
const { readFileSync } = require("node:fs");
const { join } = require("node:path");
const { test } = require("node:test");
const { runInNewContext } = require("node:vm");

const window = {};
runInNewContext(readFileSync(join(__dirname, "../src/game/day.js"), "utf8"), { window });
const Day = window.Day;

function waitSteps(day, steps) {
  for (let step = 0; step < steps; step++) day = Day.wait(day);
  return day;
}

function startConflict(day = Day.start()) {
  return Day.startConflict(Day.openDispute(day));
}

test("оба бытовых поручения можно пропустить, а наряд обязателен и доступен после 17:30", () => {
  let day = Day.move(Day.move(Day.start(), "yard"), "recreation");
  day = waitSteps(day, 6);
  day = waitSteps(Day.acknowledgeStory(day), 10);
  assert.equal(day.time, Day.END);
  assert.equal(day.finished, false);
  assert.equal(day.encounter, null);
  assert.equal(Day.wait(day), day);

  day = Day.move(Day.move(day, "yard"), "barracks");
  assert.equal(Day.canServe(day), true);
  day = Day.serve(day);
  assert.equal(day.finished, true);
  assert.equal(day.tasks[Day.tasks.duty], "done");
  assert.equal(day.tasks[Day.tasks.washroom], "skipped");
  assert.equal(day.tasks[Day.tasks.barracks], "skipped");
});

test("на обходе замечание появляется один раз и не лишает доступа к наряду", () => {
  let day = Day.move(Day.start(), "yard");
  day = waitSteps(day, 4);
  assert.equal(day.encounter, null);
  day = Day.wait(day);
  const encounter = day.encounter;
  assert.equal(encounter.zone, "yard");
  assert.equal(Day.formatTime(encounter.time), "16:30");

  day = Day.move(day, "barracks");
  day = Day.serve(day);
  assert.equal(day.tasks[Day.tasks.duty], "done");
  assert.equal(day.encounter, encounter);
  assert.equal(day.discipline, null);
});

test("завершённая уборка санузла исключает замечание на обходе", () => {
  let day = Day.clean(Day.move(Day.start(), "washroom"));
  day = Day.acknowledgeStory(waitSteps(day, 5));
  day = waitSteps(day, 4);
  assert.equal(Day.formatTime(day.time), "17:00");
  assert.equal(day.tasks[Day.tasks.washroom], "done");
  assert.equal(day.encounter, null);
});

test("согласие закрывает поручение, оставляет уважение прежним и занимает 10 минут", () => {
  const day = Day.acceptDispute(Day.openDispute(Day.start()));
  assert.equal(day.conflict.outcome, "accepted");
  assert.equal(day.tasks[Day.tasks.barracks], "done");
  assert.equal(Day.formatTime(day.time), "16:10");
  assert.equal(day.respect, 0);
  assert.equal(Day.canServe(day), true);
  assert.equal(Day.openDispute(day), day);
});

test("поражение оставляет уборку, которую можно сделать после 17:30", () => {
  let day = Day.playRound(Day.playRound(startConflict(), "square"), "square");
  assert.equal(day.conflict.outcome, "lost");
  assert.equal(day.tasks[Day.tasks.barracks], "required");
  assert.equal(day.respect, 0);
  assert.equal(Day.canServe(day), true);

  day = waitSteps(Day.serve(day), 4);
  day = waitSteps(Day.acknowledgeStory(day), 10);
  assert.equal(day.time, Day.END);
  assert.equal(day.finished, false);
  day = Day.finishCleaning(day);
  assert.equal(day.tasks[Day.tasks.barracks], "done");
  assert.equal(day.finished, true);
});

test("победа снимает поручение и даёт ровно одно очко уважения", () => {
  const day = Day.playRound(Day.playRound(startConflict(), "circle"), "square");
  assert.equal(day.conflict.outcome, "won");
  assert.equal(day.tasks[Day.tasks.barracks], "cancelled");
  assert.equal(day.respect, 1);
  assert.equal(Day.canServe(day), true);
  assert.equal(Day.openDispute(day), day);
  assert.equal(Day.playRound(day, "square"), day);
  const returned = Day.move(Day.move(day, "yard"), "barracks");
  assert.equal(returned.respect, 1);
  assert.equal(Day.openDispute(returned), returned);
});

test("при обходе вмешательство имеет приоритет, а записка ждёт развязки", () => {
  let day = startConflict(waitSteps(Day.start(), 7));
  assert.equal(Day.move(day, "yard"), day);
  assert.equal(Day.wait(day), day);
  assert.equal(Day.serve(day), day);
  day = Day.playRound(day, "circle");
  assert.equal(Day.formatTime(day.time), "16:40");
  assert.equal(day.story.status, "ready");
  assert.equal(Day.modal(day), "active");
  assert.equal(Day.acknowledgeStory(day), day);

  day = Day.playRound(day, "square");
  assert.equal(Day.formatTime(day.time), "16:45");
  assert.equal(day.conflict.outcome, "interrupted");
  assert.equal(day.respect, 0);
  assert.equal(day.tasks[Day.tasks.barracks], "cancelled");
  assert.equal(day.encounter, null);
  assert.equal(day.discipline.id, "reprimand");
  assert.equal(Day.modal(day), "story");
  assert.equal(Day.playRound(day, "square"), day);

  day = Day.acknowledgeStory(day);
  assert.equal(Day.canServe(day), true);
  assert.equal(day.story.status, "seen");
  assert.equal(Day.acknowledgeStory(day), day);
});

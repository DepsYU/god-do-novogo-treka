"use strict";

const Day = window.Day;
const byId = (id) => document.getElementById(id);
const clock = byId("clock");
const locationLabel = byId("location");
const zones = document.querySelectorAll("[data-zone]");
const wait = byId("wait");
const result = byId("result");
const scene = byId("scene");
const sceneTitle = byId("scene-title");

const taskLabels = {
  pending: "Можно выполнить или пропустить",
  done: "Выполнено",
  required: "Илья проиграл. Уборку нужно закончить.",
  cancelled: "Снято",
  skipped: "Пропущено",
};
const reactions = {
  accepted: "Мирон: «Спасибо, вдвоём быстрее».",
  lost: "Мирон оставил ведро у входа после стычки.",
  won: "Илья выиграл стычку. Мирон снял поручение. Уважение выросло на 1.",
  interrupted: "Савелий остановил стычку. Мирон убрал ведро, поручение снято.",
};
const sceneTitles = { offer: "Предложение Мирона", active: "Стычка в казарме", story: "Записка из дома" };
const symbols = { circle: "Круг ●", square: "Квадрат ■" };

let day;
let sceneMode = null;

function setText(element, value) {
  if (element.textContent !== value) element.textContent = value;
}

function showMap() {
  const exits = Object.values(Day.zones[day.zone].exits);
  const next = Day.nextRound(day);
  const patrolRelevant = !day.finished && day.tasks[Day.tasks.washroom] === "pending" && !day.encounter;
  for (const zone of zones) {
    const current = zone.dataset.zone === day.zone;
    zone.classList.toggle("current", current);
    zone.classList.toggle("risk", patrolRelevant && next?.zone === zone.dataset.zone);
    zone.disabled = !Day.canRoam(day) || !exits.includes(zone.dataset.zone);
  }
  const patrol = byId("patrol");
  patrol.hidden = !patrolRelevant || !next;
  if (next) patrol.textContent = `В ${Day.formatTime(next.time)} дежурный будет ${next.place}. При встрече он спросит про уборку санузла.`;
}

function showJournal() {
  const duty = day.tasks[Day.tasks.duty];
  const barracks = day.tasks[Day.tasks.barracks];
  const outcome = day.conflict.outcome;
  setText(byId("duty-status"), duty === "done" ? "Выполнено" : "Доступно у входа в казарму");
  setText(byId("chore-status"), taskLabels[day.tasks[Day.tasks.washroom]]);
  setText(byId("barracks-status"), taskLabels[barracks]);
  byId("barracks-kind").textContent = barracks === "required" || outcome === "lost"
    ? "Обязательное · после стычки" : "Бытовое · необязательное";

  byId("serve").hidden = !Day.canServe(day);
  byId("clean").hidden = !Day.canClean(day);
  byId("offer").hidden = !Day.canOpenDispute(day);
  byId("finish-cleaning").hidden = !Day.canFinishCleaning(day);
  wait.disabled = !Day.canRoam(day) || day.time === Day.END;
  byId("late").hidden = day.time < Day.END || day.finished;

  setText(byId("respect"), String(day.respect));
  const reaction = outcome === "won" && day.zone === "barracks"
    ? `${reactions.won} Мирон: «Сам домою. Покажешь, что у тебя в блокноте?»`
    : reactions[outcome] ?? "";
  const reactionLabel = byId("reaction");
  setText(reactionLabel, reaction);
  reactionLabel.hidden = !reaction;
  setText(byId("discipline"), day.discipline
    ? "Выговор за стычку в казарме. Савелий увидел её во время обхода." : "");
  setText(byId("notice"), day.encounter
    ? "Савелий сделал замечание: он встретил Илью во время обхода, пока пол в санузле оставался грязным." : "");
}

function showScene() {
  const mode = Day.modal(day);
  if (mode === "active") {
    setText(byId("cue"), `Ход ${day.conflict.round + 1} из 2. ${symbols[Day.conflictCue(day)]}`);
    const queued = byId("queued-story");
    setText(queued, day.story.status === "ready" ? "Из дома передали записку. Илья заберёт её после стычки." : "");
    queued.hidden = day.story.status !== "ready";
    const visit = Day.nextRound(day, day.zone);
    const risk = byId("conflict-risk");
    risk.hidden = !visit;
    if (visit) setText(risk, `Савелий зайдёт в казарму в ${Day.formatTime(visit.time)}.`);
  }
  if (mode === sceneMode) return;

  sceneMode = mode;
  if (!mode) {
    scene.close();
    return;
  }
  for (const key of Object.keys(sceneTitles)) byId(`scene-${key}`).hidden = key !== mode;
  sceneTitle.textContent = sceneTitles[mode];
  if (!scene.open) scene.showModal();
  sceneTitle.focus();
}

function showResult() {
  result.hidden = !day.finished;
  if (!day.finished) return;

  const cleaned = day.tasks[Day.tasks.washroom] === "done";
  const washroom = cleaned ? "Уборка санузла выполнена." : "Уборка санузла пропущена.";
  const summary = ["Наряд выполнен.", washroom];
  if (day.encounter) {
    summary.push("Попался дежурному во время обхода.");
  } else if (!day.discipline) {
    summary.push(cleaned ? "Обход прошёл без замечаний." : "Избежал дежурного во время свободного отрезка.");
  }
  if (day.discipline) summary.push("Савелий прервал стычку в казарме и объявил выговор.");
  byId("outcome").textContent = summary.join(" ");
  byId("result-title").focus();
}

function showDay() {
  const time = Day.formatTime(day.time);
  clock.textContent = time;
  clock.dateTime = time;
  locationLabel.textContent = Day.zones[day.zone].name;
  showMap();
  showJournal();
  showScene();
  showResult();
}

function startDay() {
  day = Day.start();
  byId("intro").hidden = true;
  byId("play").hidden = false;
  showDay();
  locationLabel.focus();
}

function update(nextDay, focus = null) {
  if (nextDay === day) return;

  day = nextDay;
  showDay();
  if (focus && Day.canRoam(day)) {
    (focus.hidden || focus.disabled ? locationLabel : focus).focus();
  }
}

const actions = {
  wait: [Day.wait],
  serve: [Day.serve, wait],
  clean: [Day.clean, wait],
  offer: [Day.openDispute],
  accept: [Day.acceptDispute, locationLabel],
  refuse: [Day.startConflict],
  "dismiss-offer": [Day.closeOffer, byId("offer")],
  "finish-cleaning": [Day.finishCleaning, wait],
  "continue-story": [Day.acknowledgeStory, locationLabel],
};
for (const [id, [action, focus]] of Object.entries(actions)) {
  byId(id).addEventListener("click", () => update(action(day), focus));
}
for (const zone of zones) {
  zone.addEventListener("click", () => update(Day.move(day, zone.dataset.zone), locationLabel));
}
for (const button of scene.querySelectorAll("[data-symbol]")) {
  button.addEventListener("click", () => update(Day.playRound(day, button.dataset.symbol), locationLabel));
}
scene.addEventListener("cancel", (event) => {
  event.preventDefault();
  if (sceneMode === "offer") update(Day.closeOffer(day), byId("offer"));
});
byId("start").addEventListener("click", startDay);
byId("restart").addEventListener("click", startDay);

document.addEventListener("keydown", (event) => {
  if (!day || !Day.canRoam(day) || event.altKey || event.ctrlKey || event.metaKey) return;
  if (!["ArrowUp", "ArrowDown", "ArrowLeft", "ArrowRight"].includes(event.key)) return;

  event.preventDefault();
  if (event.repeat) return;

  const destination = Day.zones[day.zone].exits[event.key];
  if (destination) update(Day.move(day, destination), locationLabel);
});

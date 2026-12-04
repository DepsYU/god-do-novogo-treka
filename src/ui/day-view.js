"use strict";

const Day = window.Day;
const intro = document.querySelector("#intro");
const play = document.querySelector("#play");
const clock = document.querySelector("#clock");
const locationLabel = document.querySelector("#location");
const zones = document.querySelectorAll("[data-zone]");
const choreStatus = document.querySelector("#chore-status");
const patrol = document.querySelector("#patrol");
const clean = document.querySelector("#clean");
const wait = document.querySelector("#wait");
const notice = document.querySelector("#notice");
const result = document.querySelector("#result");
const outcome = document.querySelector("#outcome");

const reprimand = "Дежурный Савелий сделал замечание: он встретил Илью во время обхода, пока пол в санузле ещё оставался грязным.";

let day;

function showDay() {
  const finished = day.time === Day.END;
  const time = Day.formatTime(day.time);
  const exits = Object.values(Day.zones[day.zone].exits);
  const next = Day.nextRound(day);

  clock.textContent = time;
  clock.dateTime = time;
  locationLabel.textContent = Day.zones[day.zone].name;
  for (const zone of zones) {
    const current = zone.dataset.zone === day.zone;
    zone.classList.toggle("current", current);
    zone.classList.toggle("risk", next?.zone === zone.dataset.zone && !day.cleaned && !day.noticed);
    zone.disabled = finished || !exits.includes(zone.dataset.zone);
  }

  const task = day.cleaned ? "Выполнено" : finished ? "Пропущено" : "Можно выполнить или пропустить";
  if (choreStatus.textContent !== task) choreStatus.textContent = task;
  patrol.hidden = finished || day.cleaned || day.noticed;
  patrol.textContent = next
    ? `В ${Day.formatTime(next.time)} дежурный будет ${next.place}. При встрече он спросит про уборку.`
    : "Обход окончен. Построение в 17:30.";
  clean.hidden = !Day.canClean(day);
  wait.disabled = finished;

  const message = day.noticed ? reprimand : "";
  if (notice.textContent !== message) notice.textContent = message;

  result.hidden = !finished;
  if (finished) {
    const chore = day.cleaned ? "Поручение выполнено." : "Поручение пропущено.";
    const encounter = day.noticed ? "Попался дежурному." : day.cleaned ? "День прошёл без замечаний." : "Избежал дежурного.";
    outcome.textContent = `${encounter} ${chore}`;
    result.querySelector("h2").focus();
  }
}

function startDay() {
  day = Day.start();
  intro.hidden = true;
  play.hidden = false;
  showDay();
  locationLabel.focus();
}

function update(nextDay) {
  if (nextDay === day) return;

  day = nextDay;
  showDay();
}

document.querySelector("#start").addEventListener("click", startDay);
document.querySelector("#restart").addEventListener("click", startDay);
wait.addEventListener("click", () => update(Day.wait(day)));
clean.addEventListener("click", () => {
  update(Day.clean(day));
  if (day.time !== Day.END) wait.focus();
});
for (const zone of zones) {
  zone.addEventListener("click", () => {
    update(Day.move(day, zone.dataset.zone));
    if (day.time !== Day.END) locationLabel.focus();
  });
}

document.addEventListener("keydown", (event) => {
  if (!day || day.time === Day.END || event.altKey || event.ctrlKey || event.metaKey) return;
  if (!["ArrowUp", "ArrowDown", "ArrowLeft", "ArrowRight"].includes(event.key)) return;

  event.preventDefault();
  if (event.repeat) return;

  const destination = Day.zones[day.zone].exits[event.key];
  if (destination) {
    update(Day.move(day, destination));
    if (day.time !== Day.END) locationLabel.focus();
  }
});

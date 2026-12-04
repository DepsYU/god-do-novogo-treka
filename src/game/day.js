"use strict";

window.Day = (() => {
  const STEP = 5;
  const CLEAN_DURATION = 10;
  const END = 17 * 60 + 30;

  const zones = {
    washroom: { name: "Санузел", exits: { ArrowDown: "barracks" } },
    recreation: { name: "Комната отдыха", exits: { ArrowDown: "yard" } },
    barracks: { name: "Казарма", exits: { ArrowUp: "washroom", ArrowRight: "yard" } },
    yard: { name: "Двор", exits: { ArrowUp: "recreation", ArrowLeft: "barracks" } },
  };

  const rounds = [
    { time: 16 * 60 + 30, zone: "yard", place: "во дворе" },
    { time: 16 * 60 + 45, zone: "barracks", place: "в казарме" },
    { time: 17 * 60, zone: "washroom", place: "в санузле" },
    { time: 17 * 60 + 15, zone: "yard", place: "во дворе" },
  ];

  function start() {
    return {
      time: 16 * 60,
      zone: "barracks",
      cleaned: false,
      noticed: false,
    };
  }

  function advanceTime(day, duration) {
    const time = Math.min(day.time + duration, END);
    const noticed = day.noticed || (!day.cleaned && rounds.some((visit) =>
      visit.zone === day.zone && visit.time > day.time && visit.time <= time
    ));
    return { ...day, time, noticed };
  }

  function move(day, destination) {
    if (day.time === END || !Object.values(zones[day.zone].exits).includes(destination)) {
      return day;
    }
    return advanceTime({ ...day, zone: destination }, STEP);
  }

  function wait(day) {
    return day.time === END ? day : advanceTime(day, STEP);
  }

  function canClean(day) {
    return day.zone === "washroom" && !day.cleaned && day.time + CLEAN_DURATION <= END;
  }

  function clean(day) {
    if (!canClean(day)) return day;

    const afterWork = advanceTime(day, CLEAN_DURATION);
    return { ...afterWork, cleaned: true };
  }

  function nextRound(day) {
    return rounds.find((visit) => visit.time > day.time);
  }

  function formatTime(minutes) {
    return [Math.floor(minutes / 60), minutes % 60]
      .map((value) => String(value).padStart(2, "0"))
      .join(":");
  }

  return { END, zones, start, move, wait, canClean, clean, nextRound, formatTime };
})();

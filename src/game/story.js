"use strict";

window.Story = (() => {
  const chapters = window.Chapters;
  const settledStartTime = 18 * 60;
  const settledEndTime = 19 * 60;

  function chapter(state) {
    return chapters.find(({ id }) => id === state.chapterId);
  }

  function scene(state) {
    return chapter(state).scenes?.find(({ id }) => id === state.sceneId);
  }

  function enter(state, next) {
    return { ...state, chapterId: next.id, sceneId: next.entry ?? next.scenes[0].id };
  }

  function enterNext(state) {
    return enter(state, chapters[chapters.indexOf(chapter(state)) + 1]);
  }

  function start() {
    return enter({ schemaVersion: 1, responses: {}, dayResult: null, settled: null }, chapters[0]);
  }

  function choose(state, choiceId) {
    const currentScene = scene(state);
    if (!currentScene?.choices.some(({ id }) => id === choiceId)) return state;

    const scenes = chapter(state).scenes;
    const nextScene = scenes[scenes.indexOf(currentScene) + 1];
    const responses = currentScene.choices.length > 1
      ? { ...state.responses, [currentScene.id]: choiceId } : state.responses;
    const next = { ...state, responses };
    if (nextScene) return { ...next, sceneId: nextScene.id };
    if (state.chapterId === "breakup") {
      return enterNext({
        ...next,
        settled: { time: settledStartTime, zone: "yard", ledger: "pending", cup: "pending", mess: "pending" },
      });
    }
    return enterNext(next);
  }

  function completeDay(state, day) {
    if (state.chapterId !== "first-days" || !day.finished) return state;
    return enterNext({ ...state, dayResult: day });
  }

  function advanceSettled(state, patch = {}) {
    return {
      ...state,
      settled: { ...state.settled, time: Math.min(state.settled.time + 5, settledEndTime), ...patch },
    };
  }

  function move(state, destination) {
    if (state.chapterId !== "settled") return state;
    const exits = window.Day.zones[state.settled.zone].exits;
    return Object.values(exits).includes(destination) ? advanceSettled(state, { zone: destination }) : state;
  }

  function available(state) {
    const actions = new Set();
    if (state.settled.time < settledEndTime) actions.add("wait");
    if (state.chapterId !== "settled") return actions;

    const { zone, ledger, cup, mess, time } = state.settled;
    if (time < settledEndTime) actions.add("wait");
    if (zone === "barracks" && ledger === "pending") actions.add("ledger");
    if (zone === "washroom" && cup === "pending") actions.add("cup");
    if (zone === "recreation" && mess === "pending") actions.add("miron");
    if (zone === "recreation" && mess === "asked") {
      actions.add("protect");
      actions.add("name");
    }
    if (zone === "yard" && ledger === "done") actions.add("hand-over");
    return actions;
  }

  function settledAction(state, action) {
    if (!available(state).has(action)) return state;

    switch (action) {
      case "wait": return advanceSettled(state);
      case "ledger": return advanceSettled(state, { ledger: "done" });
      case "cup": return advanceSettled(state, { cup: "done" });
      case "miron": return { ...state, settled: { ...state.settled, mess: "asked" } };
      case "protect":
      case "name": return advanceSettled(state, { mess: action });
      case "hand-over": return enterNext(state);
    }
  }

  function respect(state) {
    return (state.dayResult?.respect ?? 0) + Number(state.settled?.mess === "protect");
  }

  return { start, chapter, scene, choose, completeDay, move, available, settledAction, respect };
})();

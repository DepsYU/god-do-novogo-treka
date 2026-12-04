"use strict";

window.mountPartMap = (container, onMove) => {
  const { zones } = window.Day;
  const template = document.getElementById("part-map");
  container.append(template.content.cloneNode(true));
  const buttons = container.querySelectorAll("[data-zone]");
  let position;
  let enabled = false;

  for (const button of buttons) {
    button.addEventListener("click", () => onMove(button.dataset.zone));
  }

  document.addEventListener("keydown", (event) => {
    if (!enabled || container.closest("[hidden], [inert]") || event.altKey || event.ctrlKey || event.metaKey) return;
    if (!["ArrowUp", "ArrowDown", "ArrowLeft", "ArrowRight"].includes(event.key)) return;

    event.preventDefault();
    const destination = zones[position].exits[event.key];
    if (!event.repeat && destination) onMove(destination);
  });

  return (zone, canMove, riskZone) => {
    position = zone;
    enabled = canMove;
    const exits = Object.values(zones[zone].exits);
    for (const button of buttons) {
      button.classList.toggle("current", button.dataset.zone === zone);
      button.classList.toggle("risk", button.dataset.zone === riskZone);
      button.disabled = !canMove || !exits.includes(button.dataset.zone);
    }
  };
};

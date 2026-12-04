"use strict";

const DURATIONS_MIN = { work: 25, short: 5, long: 15 };
const POMODOROS_BEFORE_LONG = 4;

const timerEl = document.getElementById("timer");
const counterEl = document.getElementById("counter");
const startBtn = document.getElementById("startBtn");
const resetBtn = document.getElementById("resetBtn");
const modeBtns = document.querySelectorAll(".modes__btn");

let mode = "work";
let remainingMs = DURATIONS_MIN[mode] * 60 * 1000;
let endTime = 0;
let intervalId = null;
let completedInCycle = 0;

function formatTime(ms) {
  const totalSec = Math.max(0, Math.ceil(ms / 1000));
  const min = String(Math.floor(totalSec / 60)).padStart(2, "0");
  const sec = String(totalSec % 60).padStart(2, "0");
  return `${min}:${sec}`;
}

function isRunning() {
  return intervalId !== null;
}

function render() {
  const text = formatTime(remainingMs);
  timerEl.textContent = text;
  counterEl.textContent = `Помидоры: ${completedInCycle} / ${POMODOROS_BEFORE_LONG}`;
  startBtn.textContent = isRunning() ? "Пауза" : "Старт";
  document.title = isRunning() ? `${text} — Pomodoro` : "Pomodoro";
}

function finish() {
  let nextMode;

  if (mode === "work") {
    completedInCycle++;
    nextMode = completedInCycle >= POMODOROS_BEFORE_LONG ? "long" : "short";
  } else {
    if (mode === "long") {
      completedInCycle = 0;
    }
    nextMode = "work";
  }

  setMode(nextMode);
}

function tick() {
  remainingMs = endTime - Date.now();
  if (remainingMs <= 0) {
    remainingMs = 0;
    stop();
    render();
    finish();
    return;
  }
  render();
}

function start() {
  if (isRunning() || remainingMs <= 0) return;
  endTime = Date.now() + remainingMs;
  intervalId = setInterval(tick, 250);
  render();
}

function stop() {
  clearInterval(intervalId);
  intervalId = null;
}

function pause() {
  if (!isRunning()) return;
  remainingMs = Math.max(0, endTime - Date.now());
  stop();
  render();
}

function reset() {
  stop();
  remainingMs = DURATIONS_MIN[mode] * 60 * 1000;
  render();
}

function setMode(newMode) {
  mode = newMode;
  document.body.dataset.mode = mode;
  modeBtns.forEach((btn) => {
    btn.setAttribute("aria-pressed", String(btn.dataset.mode === mode));
  });
  reset();
}

startBtn.addEventListener("click", () => (isRunning() ? pause() : start()));
resetBtn.addEventListener("click", reset);
modeBtns.forEach((btn) => {
  btn.addEventListener("click", () => setMode(btn.dataset.mode));
});

render();
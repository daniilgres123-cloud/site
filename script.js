"use strict";

const DEFAULT_SETTINGS = { work: 25, short: 5, long: 15, cycles: 4 };

const LIMITS = {
  work: { min: 1, max: 180, label: "Работа" },
  short: { min: 1, max: 60, label: "Короткий перерыв" },
  long: { min: 1, max: 120, label: "Длинный перерыв" },
  cycles: { min: 1, max: 10, label: "Помидоры до длинного перерыва" },
};

const timerEl = document.getElementById("timer");
const counterEl = document.getElementById("counter");
const startBtn = document.getElementById("startBtn");
const resetBtn = document.getElementById("resetBtn");
const modeBtns = document.querySelectorAll(".modes__btn");
const saveSettingsBtn = document.getElementById("saveSettingsBtn");
const settingsMsg = document.getElementById("settingsMsg");

const settingsInputs = {
  work: document.getElementById("setWork"),
  short: document.getElementById("setShort"),
  long: document.getElementById("setLong"),
  cycles: document.getElementById("setCycles"),
};

let settings = { ...DEFAULT_SETTINGS };
let mode = "work";
let remainingMs = durationMs(mode);
let endTime = 0;
let intervalId = null;
let completedInCycle = 0;
let audioCtx = null;

function durationMs(m) {
  return settings[m] * 60 * 1000;
}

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
  counterEl.textContent = `Помидоры: ${completedInCycle} / ${settings.cycles}`;
  startBtn.textContent = isRunning() ? "Пауза" : "Старт";
  document.title = isRunning() ? `${text} — Pomodoro` : "Pomodoro";
}

function getAudioCtx() {
  if (!audioCtx) {
    const Ctx = window.AudioContext || window.webkitAudioContext;
    if (!Ctx) return null;
    audioCtx = new Ctx();
  }
  return audioCtx;
}

function playSound() {
  try {
    const ctx = getAudioCtx();
    if (!ctx) return;
    if (ctx.state === "suspended") ctx.resume();

    [0, 0.35, 0.7].forEach((offset) => {
      const t = ctx.currentTime + offset;
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = "sine";
      osc.frequency.value = 880;
      gain.gain.setValueAtTime(0.0001, t);
      gain.gain.exponentialRampToValueAtTime(0.3, t + 0.02);
      gain.gain.exponentialRampToValueAtTime(0.0001, t + 0.25);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(t);
      osc.stop(t + 0.3);
    });
  } catch (err) {
    console.warn("Не удалось воспроизвести звук:", err);
  }
}

function requestNotificationPermission() {
  if (!("Notification" in window)) return;
  if (Notification.permission === "default") {
    try {
      Notification.requestPermission();
    } catch (err) {
      console.warn("Не удалось запросить разрешение:", err);
    }
  }
}

function notify(text) {
  if (!("Notification" in window)) return;
  if (Notification.permission !== "granted") return;
  try {
    new Notification("Pomodoro", { body: text });
  } catch (err) {
    console.warn("Не удалось показать уведомление:", err);
  }
}

function finish() {
  let nextMode;
  let message;

  if (mode === "work") {
    completedInCycle++;
    nextMode = completedInCycle >= settings.cycles ? "long" : "short";
    message = nextMode === "long"
      ? "Помидор готов. Пора на длинный перерыв."
      : "Помидор готов. Пора отдохнуть.";
  } else {
    if (mode === "long") {
      completedInCycle = 0;
    }
    nextMode = "work";
    message = "Перерыв закончился. Пора работать.";
  }

  playSound();
  notify(message);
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
  getAudioCtx();
  requestNotificationPermission();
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
  remainingMs = durationMs(mode);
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

function validateSettings(raw) {
  const values = {};
  const errors = [];
  const invalidKeys = [];

  for (const key of Object.keys(LIMITS)) {
    const { min, max, label } = LIMITS[key];
    const text = String(raw[key]).trim();

    if (text === "") {
      errors.push(`${label}: поле пустое или введено не число`);
      invalidKeys.push(key);
      continue;
    }

    const num = Number(text);

    if (!Number.isInteger(num)) {
      errors.push(`${label}: введи целое число`);
      invalidKeys.push(key);
      continue;
    }

    if (num < min || num > max) {
      errors.push(`${label}: число от ${min} до ${max}`);
      invalidKeys.push(key);
      continue;
    }

    values[key] = num;
  }

  return { values, errors, invalidKeys };
}

function fillSettingsInputs() {
  for (const key of Object.keys(settingsInputs)) {
    settingsInputs[key].value = settings[key];
    settingsInputs[key].removeAttribute("aria-invalid");
  }
}

function saveSettings() {
  const raw = {};
  for (const key of Object.keys(settingsInputs)) {
    raw[key] = settingsInputs[key].value;
  }

  const { values, errors, invalidKeys } = validateSettings(raw);

  for (const key of Object.keys(settingsInputs)) {
    if (invalidKeys.includes(key)) {
      settingsInputs[key].setAttribute("aria-invalid", "true");
    } else {
      settingsInputs[key].removeAttribute("aria-invalid");
    }
  }

  if (errors.length > 0) {
    settingsMsg.textContent = errors.join("\n");
    return;
  }

  settings = values;
  if (completedInCycle >= settings.cycles) {
    completedInCycle = 0;
  }
  reset();
  settingsMsg.textContent = "Настройки сохранены";
}

startBtn.addEventListener("click", () => (isRunning() ? pause() : start()));
resetBtn.addEventListener("click", reset);
saveSettingsBtn.addEventListener("click", saveSettings);
modeBtns.forEach((btn) => {
  btn.addEventListener("click", () => setMode(btn.dataset.mode));
});

fillSettingsInputs();
render();
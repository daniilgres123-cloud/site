"use strict";

const DEFAULT_SETTINGS = { work: 25, short: 5, long: 15, cycles: 4 };

const LIMITS = {
  work: { min: 1, max: 180, label: "Работа" },
  short: { min: 1, max: 60, label: "Короткий перерыв" },
  long: { min: 1, max: 120, label: "Длинный перерыв" },
  cycles: { min: 1, max: 10, label: "Помидоры до длинного перерыва" },
};

const SETTINGS_KEY = "pomodoro:settings";
const SESSIONS_KEY = "pomodoro:sessions";

const timerEl = document.getElementById("timer");
const counterEl = document.getElementById("counter");
const startBtn = document.getElementById("startBtn");
const resetBtn = document.getElementById("resetBtn");
const modeBtns = document.querySelectorAll(".modes__btn");
const taskInput = document.getElementById("taskInput");
const resultEl = document.getElementById("result");
const gardenEl = document.getElementById("garden");
const settingsBox = document.getElementById("settingsBox");
const saveSettingsBtn = document.getElementById("saveSettingsBtn");
const settingsMsg = document.getElementById("settingsMsg");
const statsBox = document.getElementById("statsBox");
const statsToday = document.getElementById("statsToday");
const chartEl = document.getElementById("chart");
const tasksTitle = document.getElementById("tasksTitle");
const taskList = document.getElementById("taskList");
const clearBtn = document.getElementById("clearBtn");

const settingsInputs = {
  work: document.getElementById("setWork"),
  short: document.getElementById("setShort"),
  long: document.getElementById("setLong"),
  cycles: document.getElementById("setCycles"),
};

function readJSON(key) {
  try {
    const raw = localStorage.getItem(key);
    if (raw === null) return { ok: true, found: false, data: null };
    return { ok: true, found: true, data: JSON.parse(raw) };
  } catch (err) {
    console.warn(`Не удалось прочитать ${key}:`, err);
    return { ok: false, found: false, data: null };
  }
}

function writeJSON(key, data) {
  try {
    localStorage.setItem(key, JSON.stringify(data));
    return true;
  } catch (err) {
    console.warn(`Не удалось сохранить ${key}:`, err);
    return false;
  }
}

function removeKey(key) {
  try {
    localStorage.removeItem(key);
    return true;
  } catch (err) {
    console.warn(`Не удалось удалить ${key}:`, err);
    return false;
  }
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

function loadSettings() {
  const defaults = { ...DEFAULT_SETTINGS };
  const result = readJSON(SETTINGS_KEY);

  if (!result.ok) return { value: defaults, corrupted: true };
  if (!result.found) return { value: defaults, corrupted: false };

  if (typeof result.data !== "object" || result.data === null) {
    return { value: defaults, corrupted: true };
  }

  const { values, errors } = validateSettings(result.data);
  if (errors.length > 0) return { value: defaults, corrupted: true };

  return { value: values, corrupted: false };
}

function isValidSession(s) {
  return (
    s !== null &&
    typeof s === "object" &&
    typeof s.date === "string" &&
    typeof s.task === "string" &&
    Number.isFinite(s.minutes) &&
    Number.isFinite(s.distractions) &&
    Number.isFinite(s.focus)
  );
}

function loadSessions() {
  const result = readJSON(SESSIONS_KEY);
  if (!result.found || !Array.isArray(result.data)) return [];
  return result.data.filter(isValidSession);
}

function saveSession(session) {
  const list = loadSessions();
  list.push(session);
  return writeJSON(SESSIONS_KEY, list);
}

function dateToString(d) {
  const month = String(d.getMonth() + 1).padStart(2, "0");
  const day = String(d.getDate()).padStart(2, "0");
  return `${d.getFullYear()}-${month}-${day}`;
}

function todayString() {
  return dateToString(new Date());
}

function lastDays(n) {
  const days = [];
  for (let i = n - 1; i >= 0; i--) {
    const d = new Date();
    d.setDate(d.getDate() - i);
    days.push({
      key: dateToString(d),
      label: d.toLocaleDateString("ru-RU", { weekday: "short" }),
      num: d.getDate(),
    });
  }
  return days;
}

function plural(n, one, few, many) {
  const m10 = n % 10;
  const m100 = n % 100;
  if (m10 === 1 && m100 !== 11) return one;
  if (m10 >= 2 && m10 <= 4 && (m100 < 12 || m100 > 14)) return few;
  return many;
}

function groupByDate(sessions) {
  const byDate = {};
  for (const s of sessions) {
    if (!byDate[s.date]) byDate[s.date] = [];
    byDate[s.date].push(s);
  }
  return byDate;
}

function renderGarden(byDate) {
  gardenEl.replaceChildren();

  for (const day of lastDays(7)) {
    const row = document.createElement("div");
    row.className = "garden__row";

    const name = document.createElement("span");
    name.className = "garden__day";
    name.textContent = `${day.label} ${day.num}`;

    const plants = document.createElement("span");
    plants.className = "garden__plants";

    const list = byDate[day.key] || [];
    if (list.length === 0) {
      plants.textContent = "—";
      plants.classList.add("garden__plants--empty");
    } else {
      for (const s of list) {
        const plant = document.createElement("span");
        plant.textContent = s.distractions === 0 ? "🍅" : "🥀";
        plant.title = `${s.task}: фокус ${s.focus}%, отвлечений ${s.distractions}`;
        plants.append(plant);
      }
    }

    row.append(name, plants);
    gardenEl.append(row);
  }
}

function renderStats(sessions, byDate) {
  chartEl.replaceChildren();
  taskList.replaceChildren();

  if (sessions.length === 0) {
    statsToday.textContent = "Пока нет завершённых помидоров. Закончи рабочий интервал, и здесь появится статистика.";
    tasksTitle.hidden = true;
    return;
  }

  tasksTitle.hidden = false;

  const todayList = byDate[todayString()] || [];
  const todayMinutes = Math.round(todayList.reduce((sum, s) => sum + s.minutes, 0));
  const count = todayList.length;
  statsToday.textContent =
    `Сегодня: ${count} ${plural(count, "помидор", "помидора", "помидоров")} (${todayMinutes} мин)`;

  const days = lastDays(7);
  const counts = days.map((day) => (byDate[day.key] || []).length);
  const max = Math.max(1, ...counts);

  days.forEach((day, i) => {
    const col = document.createElement("div");
    col.className = "chart__col";

    const value = document.createElement("span");
    value.textContent = counts[i];

    const bar = document.createElement("div");
    bar.className = "chart__bar";
    bar.style.height = `${Math.round((counts[i] / max) * 100)}px`;

    const label = document.createElement("span");
    label.textContent = day.label;

    col.append(value, bar, label);
    chartEl.append(col);
  });

  const byTask = new Map();
  for (const s of sessions) {
    byTask.set(s.task, (byTask.get(s.task) || 0) + 1);
  }

  const top = [...byTask.entries()].sort((a, b) => b[1] - a[1]).slice(0, 5);
  for (const [task, n] of top) {
    const li = document.createElement("li");
    li.textContent = `${task}: ${n}`;
    taskList.append(li);
  }
}

function renderAll() {
  const sessions = loadSessions();
  const byDate = groupByDate(sessions);
  renderGarden(byDate);
  renderStats(sessions, byDate);
}

function clearHistory() {
  const ok = window.confirm("Удалить всю историю помидоров? Это действие нельзя отменить.");
  if (!ok) return;

  if (removeKey(SESSIONS_KEY)) {
    resultEl.textContent = "";
    renderAll();
  } else {
    resultEl.textContent = "Не удалось очистить историю";
  }
}

const loaded = loadSettings();
let settings = loaded.value;

let mode = "work";
let remainingMs = durationMs(mode);
let endTime = 0;
let intervalId = null;
let completedInCycle = 0;
let audioCtx = null;

let distractions = 0;
let awayMs = 0;
let hiddenAt = 0;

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

function resetTracking() {
  distractions = 0;
  awayMs = 0;
  hiddenAt = 0;
}

function handleVisibility() {
  if (mode !== "work" || !isRunning()) return;

  if (document.hidden) {
    if (hiddenAt === 0) {
      hiddenAt = Date.now();
      distractions++;
    }
  } else if (hiddenAt !== 0) {
    awayMs += Date.now() - hiddenAt;
    hiddenAt = 0;
  }
}

function recordSession() {
  if (hiddenAt !== 0) {
    awayMs += Math.max(0, Math.min(Date.now(), endTime) - hiddenAt);
    hiddenAt = 0;
  }

  const workMs = settings.work * 60 * 1000;
  const focus = Math.max(0, Math.min(100, Math.round((1 - awayMs / workMs) * 100)));
  const task = taskInput.value.trim() || "Без задачи";

  const saved = saveSession({
    date: todayString(),
    task,
    minutes: settings.work,
    distractions,
    focus,
  });

  let text = `Фокус ${focus}%, отвлечений ${distractions}`;
  if (!saved) text += ". Сессию не удалось сохранить";
  resultEl.textContent = text;
  renderAll();
}

function finish() {
  let nextMode;
  let message;

  if (mode === "work") {
    recordSession();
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
  if (mode === "work") resultEl.textContent = "";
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
  resetTracking();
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

  const saved = writeJSON(SETTINGS_KEY, settings);
  settingsMsg.textContent = saved
    ? "Настройки сохранены"
    : "Настройки применены, но браузер не дал их сохранить";
}

startBtn.addEventListener("click", () => (isRunning() ? pause() : start()));
resetBtn.addEventListener("click", reset);
saveSettingsBtn.addEventListener("click", saveSettings);
clearBtn.addEventListener("click", clearHistory);
statsBox.addEventListener("toggle", () => {
  if (statsBox.open) renderAll();
});
document.addEventListener("visibilitychange", handleVisibility);
modeBtns.forEach((btn) => {
  btn.addEventListener("click", () => setMode(btn.dataset.mode));
});

fillSettingsInputs();
render();
renderAll();

if (loaded.corrupted) {
  settingsBox.open = true;
  settingsMsg.textContent = "Сохранённые настройки повреждены, возвращены значения по умолчанию";
}
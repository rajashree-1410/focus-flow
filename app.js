(() => {
  const STORAGE_KEY = "focus_flow_state_v1";
  const RING_RADIUS = 106;
  const RING_CIRCUMFERENCE = 2 * Math.PI * RING_RADIUS;

  const todayKey = () => new Date().toISOString().slice(0, 10);

  const defaultState = {
    theme: "light",
    durations: { focus: 25, short: 5, long: 15 },
    soundEnabled: true,
    tasks: [],
    pinnedTaskId: null,
    stats: { date: todayKey(), sessions: 0, minutes: 0 },
  };

  function loadState() {
    try {
      const saved = JSON.parse(localStorage.getItem(STORAGE_KEY));
      if (!saved) return structuredClone(defaultState);
      const stats =
        saved.stats && saved.stats.date === todayKey()
          ? saved.stats
          : { date: todayKey(), sessions: 0, minutes: 0 };
      return {
        ...structuredClone(defaultState),
        ...saved,
        durations: { ...defaultState.durations, ...(saved.durations || {}) },
        stats,
      };
    } catch {
      return structuredClone(defaultState);
    }
  }

  const state = loadState();
  let mode = "focus";
  let totalSeconds = state.durations.focus * 60;
  let remainingSeconds = totalSeconds;
  let timerId = null;
  let focusStreak = 0;

  // Elements
  const root = document.documentElement;
  const ringProgress = document.getElementById("ringProgress");
  const timeDisplay = document.getElementById("timeDisplay");
  const activeTaskLabel = document.getElementById("activeTaskLabel");
  const startPauseBtn = document.getElementById("startPauseBtn");
  const resetBtn = document.getElementById("resetBtn");
  const skipBtn = document.getElementById("skipBtn");
  const modeTabs = document.querySelectorAll(".mode-tab");
  const sessionsCount = document.getElementById("sessionsCount");
  const minutesCount = document.getElementById("minutesCount");
  const themeBtn = document.getElementById("themeBtn");

  const taskForm = document.getElementById("taskForm");
  const taskInput = document.getElementById("taskInput");
  const taskList = document.getElementById("taskList");
  const emptyState = document.getElementById("emptyState");
  const clearDoneBtn = document.getElementById("clearDoneBtn");

  const settingsBtn = document.getElementById("settingsBtn");
  const settingsDialog = document.getElementById("settingsDialog");
  const settingsForm = document.getElementById("settingsForm");
  const closeSettingsBtn = document.getElementById("closeSettingsBtn");
  const cancelSettingsBtn = document.getElementById("cancelSettingsBtn");
  const focusInput = document.getElementById("focusInput");
  const shortInput = document.getElementById("shortInput");
  const longInput = document.getElementById("longInput");
  const soundToggle = document.getElementById("soundToggle");

  ringProgress.style.strokeDasharray = `${RING_CIRCUMFERENCE}`;

  function saveState() {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
  }

  function formatTime(secs) {
    const m = Math.floor(secs / 60);
    const s = secs % 60;
    return `${String(m).padStart(2, "0")}:${String(s).padStart(2, "0")}`;
  }

  function playChime() {
    if (!state.soundEnabled) return;
    try {
      const ctx = new (window.AudioContext || window.webkitAudioContext)();
      const notes = [523.25, 659.25, 783.99];
      notes.forEach((freq, i) => {
        const osc = ctx.createOscillator();
        const gain = ctx.createGain();
        osc.type = "sine";
        osc.frequency.value = freq;
        gain.gain.setValueAtTime(0.001, ctx.currentTime + i * 0.14);
        gain.gain.exponentialRampToValueAtTime(0.14, ctx.currentTime + i * 0.14 + 0.03);
        gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + i * 0.14 + 0.55);
        osc.connect(gain);
        gain.connect(ctx.destination);
        osc.start(ctx.currentTime + i * 0.14);
        osc.stop(ctx.currentTime + i * 0.14 + 0.6);
      });
    } catch {
      // Ignore Web Audio errors if blocked by browser policy
    }
  }

  function applyTheme() {
    root.setAttribute("data-theme", state.theme);
  }

  function renderTimer() {
    root.setAttribute("data-mode", mode);
    const formatted = formatTime(remainingSeconds);
    timeDisplay.textContent = formatted;
    document.title = `${formatted} — Focus Flow`;

    const progress = totalSeconds > 0 ? remainingSeconds / totalSeconds : 0;
    ringProgress.style.strokeDashoffset = `${RING_CIRCUMFERENCE * (1 - progress)}`;

    startPauseBtn.textContent = timerId ? "Pause" : remainingSeconds < totalSeconds && remainingSeconds > 0 ? "Resume" : "Start";

    modeTabs.forEach((tab) => {
      const active = tab.dataset.mode === mode;
      tab.classList.toggle("active", active);
      tab.setAttribute("aria-selected", String(active));
    });

    const pinned = state.tasks.find((t) => t.id === state.pinnedTaskId && !t.done);
    if (mode === "focus") {
      activeTaskLabel.textContent = pinned ? pinned.text : "Ready to focus";
    } else if (mode === "short") {
      activeTaskLabel.textContent = "Take a short breather";
    } else {
      activeTaskLabel.textContent = "Recharge for a while";
    }

    sessionsCount.textContent = String(state.stats.sessions);
    minutesCount.textContent = String(state.stats.minutes);
  }

  function stopTimer() {
    if (timerId !== null) {
      clearInterval(timerId);
      timerId = null;
    }
  }

  function setMode(nextMode) {
    stopTimer();
    mode = nextMode;
    totalSeconds = state.durations[mode] * 60;
    remainingSeconds = totalSeconds;
    renderTimer();
  }

  function advanceMode(completedNaturally) {
    stopTimer();
    if (mode === "focus") {
      if (completedNaturally) {
        state.stats.sessions += 1;
        state.stats.minutes += state.durations.focus;
        saveState();
      }
      focusStreak += 1;
      setMode(focusStreak % 4 === 0 ? "long" : "short");
    } else {
      setMode("focus");
    }
    if (completedNaturally) {
      playChime();
    }
  }

  function toggleTimer() {
    if (timerId !== null) {
      stopTimer();
      renderTimer();
      return;
    }
    if (remainingSeconds <= 0) {
      remainingSeconds = totalSeconds;
    }
    timerId = setInterval(() => {
      remainingSeconds -= 1;
      if (remainingSeconds <= 0) {
        remainingSeconds = 0;
        renderTimer();
        advanceMode(true);
        return;
      }
      renderTimer();
    }, 1000);
    renderTimer();
  }

  function resetTimer() {
    stopTimer();
    remainingSeconds = totalSeconds;
    renderTimer();
  }

  function renderTasks() {
    taskList.innerHTML = "";
    emptyState.classList.toggle("hidden", state.tasks.length > 0);

    state.tasks.forEach((task) => {
      const li = document.createElement("li");
      li.className = "task-item";
      if (task.done) li.classList.add("done");
      if (task.id === state.pinnedTaskId && !task.done) li.classList.add("pinned");

      const check = document.createElement("input");
      check.type = "checkbox";
      check.className = "task-check";
      check.checked = task.done;
      check.setAttribute("aria-label", `Mark "${task.text}" complete`);
      check.addEventListener("change", () => {
        task.done = check.checked;
        if (task.done && state.pinnedTaskId === task.id) {
          state.pinnedTaskId = null;
        }
        saveState();
        renderTasks();
        renderTimer();
      });

      const span = document.createElement("span");
      span.className = "task-text";
      span.textContent = task.text;
      span.title = task.done ? "" : "Click to pin to timer";
      span.addEventListener("click", () => {
        if (task.done) return;
        state.pinnedTaskId = state.pinnedTaskId === task.id ? null : task.id;
        saveState();
        renderTasks();
        renderTimer();
      });

      const del = document.createElement("button");
      del.type = "button";
      del.className = "task-delete";
      del.setAttribute("aria-label", `Delete "${task.text}"`);
      del.innerHTML =
        '<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><line x1="18" y1="6" x2="6" y2="18"></line><line x1="6" y1="6" x2="18" y2="18"></line></svg>';
      del.addEventListener("click", () => {
        state.tasks = state.tasks.filter((t) => t.id !== task.id);
        if (state.pinnedTaskId === task.id) state.pinnedTaskId = null;
        saveState();
        renderTasks();
        renderTimer();
      });

      li.append(check, span, del);
      taskList.appendChild(li);
    });
  }

  // Event listeners
  modeTabs.forEach((tab) => {
    tab.addEventListener("click", () => setMode(tab.dataset.mode));
  });

  startPauseBtn.addEventListener("click", toggleTimer);
  resetBtn.addEventListener("click", resetTimer);
  skipBtn.addEventListener("click", () => advanceMode(false));

  themeBtn.addEventListener("click", () => {
    state.theme = state.theme === "light" ? "dark" : "light";
    applyTheme();
    saveState();
  });

  taskForm.addEventListener("submit", (e) => {
    e.preventDefault();
    const text = taskInput.value.trim();
    if (!text) return;
    const newTask = { id: crypto.randomUUID ? crypto.randomUUID() : String(Date.now()), text, done: false };
    state.tasks.unshift(newTask);
    if (!state.pinnedTaskId) state.pinnedTaskId = newTask.id;
    taskInput.value = "";
    saveState();
    renderTasks();
    renderTimer();
  });

  clearDoneBtn.addEventListener("click", () => {
    state.tasks = state.tasks.filter((t) => !t.done);
    saveState();
    renderTasks();
  });

  settingsBtn.addEventListener("click", () => {
    focusInput.value = String(state.durations.focus);
    shortInput.value = String(state.durations.short);
    longInput.value = String(state.durations.long);
    soundToggle.checked = state.soundEnabled;
    settingsDialog.showModal();
  });

  closeSettingsBtn.addEventListener("click", () => settingsDialog.close());
  cancelSettingsBtn.addEventListener("click", () => settingsDialog.close());

  settingsForm.addEventListener("submit", (e) => {
    e.preventDefault();
    state.durations.focus = Math.min(120, Math.max(1, Number(focusInput.value) || 25));
    state.durations.short = Math.min(60, Math.max(1, Number(shortInput.value) || 5));
    state.durations.long = Math.min(60, Math.max(1, Number(longInput.value) || 15));
    state.soundEnabled = soundToggle.checked;
    saveState();
    stopTimer();
    totalSeconds = state.durations[mode] * 60;
    remainingSeconds = totalSeconds;
    renderTimer();
    settingsDialog.close();
  });

  document.addEventListener("keydown", (e) => {
    if (settingsDialog.open) return;
    const tag = document.activeElement?.tagName;
    if (tag === "INPUT" || tag === "TEXTAREA") return;
    if (e.code === "Space") {
      e.preventDefault();
      toggleTimer();
    } else if (e.key === "r" || e.key === "R") {
      resetTimer();
    }
  });

  // Initial render
  applyTheme();
  renderTasks();
  renderTimer();
})();

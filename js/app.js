/* =====================================================================
   app.js — the controller. Wires up the buttons, the player loop,
   click-to-inspect, the activity log, progress bar and shortcuts.
   ===================================================================== */
window.KV = window.KV || {};

(function () {
  const PHASES = ["CI", "CD", "RUN", "SERVE"];
  const PHASE_LABEL = {
    CI: "① CI",
    CD: "② Schedule",
    RUN: "③ Run",
    SERVE: "④ Serve",
  };

  // ----- player state -----
  let currentStep = -1; // index of the last completed step
  let running = false; // auto-play in progress
  let paused = false;
  let activeToken = null; // cancellation token for the in-flight run

  // ----- dom refs -----
  const $ = (id) => document.getElementById(id);
  const dom = {};

  function cacheDom() {
    [
      "btn-deploy",
      "btn-pause",
      "btn-prev",
      "btn-next",
      "btn-reset",
      "speed",
      "speed-val",
      "overlay",
      "overlay-deploy",
      "step-phase",
      "step-counter",
      "step-title",
      "step-text",
      "progress-fill",
      "log",
      "detail-empty",
      "detail-body",
      "detail-icon",
      "detail-name",
      "detail-kind",
      "detail-desc",
    ].forEach((id) => (dom[id] = $(id)));
  }

  // ----- cancellation -----
  function newToken() {
    if (activeToken) activeToken.cancelled = true;
    activeToken = { cancelled: false };
    return activeToken;
  }
  function cancelActive() {
    if (activeToken) activeToken.cancelled = true;
  }

  // ----- panels -----
  function setProgress(index) {
    const pct = ((index + 1) / KV.steps.length) * 100;
    dom["progress-fill"].style.width = Math.max(0, pct) + "%";
  }

  function setPhaseChips(phase) {
    const activeIdx = PHASES.indexOf(phase);
    document.querySelectorAll(".phase-chip").forEach((chip) => {
      const idx = PHASES.indexOf(chip.dataset.phase);
      chip.classList.toggle("active", idx === activeIdx);
      chip.classList.toggle("done", idx >= 0 && idx < activeIdx);
    });
  }

  function updateStepPanel(i) {
    const step = KV.steps[i];
    dom["step-phase"].textContent = PHASE_LABEL[step.phase] || step.phase;
    dom["step-counter"].textContent = `${i + 1} / ${KV.steps.length}`;
    dom["step-title"].textContent = step.title;
    dom["step-text"].textContent = step.text;
    setPhaseChips(step.phase);
  }

  function resetPanel() {
    dom["step-phase"].textContent = "Idle";
    dom["step-counter"].textContent = `0 / ${KV.steps.length}`;
    dom["step-title"].textContent = "Welcome 👋";
    dom["step-text"].innerHTML =
      "Press <strong>Deploy</strong> to begin, or click components to explore.";
    dom["progress-fill"].style.width = "0%";
    setPhaseChips(null);
  }

  function addLog(step, i) {
    const li = document.createElement("li");
    li.className = step.phase.toLowerCase();
    li.innerHTML = `<span class="log-time">${String(i + 1).padStart(2, "0")}</span>${step.log}`;
    dom["log"].appendChild(li);
    dom["log"].scrollTop = dom["log"].scrollHeight;
  }

  function rebuildLog(uptoIndex) {
    dom["log"].innerHTML = "";
    for (let i = 0; i <= uptoIndex; i++) addLog(KV.steps[i], i);
  }

  // ----- controls enable/disable -----
  function setControls() {
    const atEnd = currentStep >= KV.steps.length - 1;
    dom["btn-pause"].disabled = !running;
    dom["btn-prev"].disabled = running || currentStep < 0;
    dom["btn-next"].disabled = running || atEnd;
    dom["btn-deploy"].disabled = running;
    dom["btn-deploy"].innerHTML =
      atEnd && !running
        ? '<span class="btn-icon">↻</span> Replay'
        : '<span class="btn-icon">🚀</span> Deploy';
    dom["btn-pause"].innerHTML = paused
      ? '<span class="btn-icon">▶️</span> Resume'
      : '<span class="btn-icon">⏸️</span> Pause';
  }

  function hideOverlay() {
    dom["overlay"].classList.add("hidden");
  }

  // ----- run one step -----
  async function runStep(i, token, instant) {
    updateStepPanel(i);
    setProgress(i);
    if (!instant) addLog(KV.steps[i], i);
    await KV.anim.runActions(KV.steps[i].actions, token, instant);
  }

  // ----- auto play from currentStep+1 → end -----
  function waitWhilePaused(token) {
    return new Promise((resolve) => {
      (function check() {
        if (token.cancelled || !paused) return resolve();
        requestAnimationFrame(check);
      })();
    });
  }

  async function play() {
    if (running) return;
    hideOverlay();
    if (currentStep >= KV.steps.length - 1) reset(); // replay from scratch

    running = true;
    paused = false;
    const token = newToken();
    setControls();

    for (let i = currentStep + 1; i < KV.steps.length; i++) {
      await waitWhilePaused(token);
      if (token.cancelled) break;
      await runStep(i, token, false);
      if (token.cancelled) break;
      currentStep = i;
      setProgress(i);
      await KV.anim.delay(450, token);
    }

    running = false;
    paused = false;
    setControls();
  }

  function togglePause() {
    if (!running) return;
    paused = !paused;
    setControls();
  }

  // ----- single step forward (manual) -----
  async function next() {
    if (running || currentStep >= KV.steps.length - 1) return;
    hideOverlay();
    const token = newToken();
    const i = currentStep + 1;
    dom["btn-next"].disabled = true;
    dom["btn-prev"].disabled = true;
    await runStep(i, token, false);
    if (!token.cancelled) {
      currentStep = i;
      setProgress(i);
    }
    setControls();
  }

  // ----- jump to a step instantly (used by Prev) -----
  function seek(target) {
    cancelActive();
    running = false;
    paused = false;
    KV.anim.reset();
    for (let i = 0; i <= target; i++) {
      updateStepPanel(i);
      KV.anim.runActions(KV.steps[i].actions, null, true); // instant
    }
    currentStep = target;
    if (target >= 0) {
      updateStepPanel(target);
      setProgress(target);
      rebuildLog(target);
    } else {
      resetPanel();
      dom["log"].innerHTML = "";
    }
    setControls();
  }

  function prev() {
    if (running || currentStep < 0) return;
    seek(currentStep - 1);
  }

  // ----- reset -----
  function reset() {
    cancelActive();
    running = false;
    paused = false;
    currentStep = -1;
    KV.anim.reset();
    dom["log"].innerHTML = "";
    resetPanel();
    clearSelection();
    setControls();
  }

  // ----- click-to-inspect -----
  let selectedId = null;
  function clearSelection() {
    if (selectedId) {
      const g = KV.diagram.compEl(selectedId);
      if (g) g.classList.remove("selected");
    }
    selectedId = null;
  }
  function selectComponent(id) {
    const c = KV.components[id];
    if (!c) return;
    clearSelection();
    selectedId = id;
    const g = KV.diagram.compEl(id);
    if (g) g.classList.add("selected");

    dom["detail-empty"].classList.add("hidden");
    dom["detail-body"].classList.remove("hidden");
    dom["detail-icon"].textContent = c.icon;
    dom["detail-name"].textContent = c.label;
    dom["detail-kind"].textContent = c.kind || c.group;
    dom["detail-desc"].textContent = c.desc;
  }

  // ----- wire everything up -----
  function init() {
    cacheDom();
    KV.diagram.build();

    // component interactions (event delegation)
    const compLayer = document.getElementById("layer-components");
    compLayer.addEventListener("click", (e) => {
      const g = e.target.closest(".comp");
      if (g) selectComponent(g.dataset.id);
    });
    compLayer.addEventListener("keydown", (e) => {
      if (e.key === "Enter" || e.key === " ") {
        const g = e.target.closest(".comp");
        if (g) {
          e.preventDefault();
          selectComponent(g.dataset.id);
        }
      }
    });

    // buttons
    dom["btn-deploy"].addEventListener("click", play);
    dom["overlay-deploy"].addEventListener("click", play);
    dom["btn-pause"].addEventListener("click", togglePause);
    dom["btn-next"].addEventListener("click", next);
    dom["btn-prev"].addEventListener("click", prev);
    dom["btn-reset"].addEventListener("click", reset);

    // speed
    dom["speed"].addEventListener("input", (e) => {
      const s = parseFloat(e.target.value);
      KV.anim.setSpeed(s);
      dom["speed-val"].textContent = s + "×";
    });

    // keyboard shortcuts
    document.addEventListener("keydown", (e) => {
      const tag = (e.target.tagName || "").toLowerCase();
      if (tag === "input" || tag === "textarea") return;
      if (e.key === " ") {
        e.preventDefault();
        if (running) togglePause();
        else play();
      } else if (e.key === "ArrowRight") {
        e.preventDefault();
        next();
      } else if (e.key === "ArrowLeft") {
        e.preventDefault();
        prev();
      } else if (e.key.toLowerCase() === "r") {
        e.preventDefault();
        reset();
      }
    });

    resetPanel();
    setControls();
  }

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", init);
  } else {
    init();
  }

  KV.app = { play, reset, next, prev };
})();

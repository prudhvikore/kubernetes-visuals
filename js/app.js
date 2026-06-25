/* =====================================================================
   app.js — the controller. Two-phase, gated flow:
     1) "Run CI"  → runs the CI pipeline steps.
     2) "Deploy to Kubernetes" (unlocked only after CI) → runs the
        cluster deployment steps.
   After deploying, the live "Cluster actions" (chaos, rolling update,
   autoscaling, load test) become available. Also handles click-to-inspect,
   the activity log, progress bar, status chips, toasts and shortcuts.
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
  const CI_END = KV.CI_END; // last CI step index
  const LAST = KV.steps.length - 1;

  // ----- controller state -----
  // stage: "idle" → "ci" (done) → "deployed"
  let stage = "idle";
  let currentStep = -1; // index of the last completed step
  let running = false; // a sequence (CI or deploy) is auto-playing
  let paused = false;
  let busy = false; // a one-off cluster action is animating
  let activeToken = null; // cancellation token for the in-flight run

  // ----- dom refs -----
  const $ = (id) => document.getElementById(id);
  const dom = {};

  function cacheDom() {
    [
      "btn-ci",
      "btn-kube",
      "btn-pause",
      "btn-reset",
      "btn-chaos",
      "btn-crash",
      "btn-nodefail",
      "btn-rolling",
      "btn-canary",
      "btn-rollback",
      "btn-scaleup",
      "btn-scaledown",
      "btn-config",
      "btn-namespaces",
      "btn-load",
      "speed",
      "speed-val",
      "overlay",
      "overlay-ci",
      "step-phase",
      "step-counter",
      "step-title",
      "step-text",
      "progress-fill",
      "stat-version",
      "stat-replicas",
      "stat-health",
      "actions-card",
      "actions-hint",
      "log",
      "toast",
      "detail-empty",
      "detail-body",
      "detail-icon",
      "detail-name",
      "detail-kind",
      "detail-desc",
      "popup",
      "popup-close",
      "popup-icon",
      "popup-name",
      "popup-kind",
      "popup-desc",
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
      "Press <strong>Run CI</strong> to build your app, then " +
      "<strong>Deploy to Kubernetes</strong>. Click any box to explore it.";
    dom["progress-fill"].style.width = "0%";
    setPhaseChips(null);
  }

  // ----- activity log -----
  function logLine(text, cls) {
    const li = document.createElement("li");
    li.className = cls || "";
    const n = dom["log"].children.length + 1;
    li.innerHTML = `<span class="log-time">${String(n).padStart(2, "0")}</span>${text}`;
    dom["log"].appendChild(li);
    dom["log"].scrollTop = dom["log"].scrollHeight;
  }
  function addLog(step) {
    logLine(step.log, step.phase.toLowerCase());
  }

  // ----- toast -----
  let toastTimer = null;
  function toast(msg) {
    const t = dom["toast"];
    if (!t) return;
    t.textContent = msg;
    t.classList.add("show");
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => t.classList.remove("show"), 2800);
  }

  // ----- deployment status chips -----
  function refreshStatus() {
    const deployed = stage === "deployed";
    const st = KV.actions.getStatus();
    dom["stat-version"].textContent = deployed ? st.tag : "—";
    dom["stat-replicas"].textContent = deployed
      ? `${st.replicas} / ${st.max}`
      : "—";
    dom["stat-health"].textContent = deployed
      ? st.healthy
        ? "🟢 Healthy"
        : "🟠 Healing"
      : "—";
  }

  // ----- controls enable/disable + labels -----
  function setControls() {
    const ciDone = stage === "ci" || stage === "deployed";
    const deployed = stage === "deployed";

    // Run CI
    dom["btn-ci"].disabled = running || busy;
    dom["btn-ci"].innerHTML =
      stage === "idle"
        ? '<span class="btn-icon">🚀</span> Run CI'
        : '<span class="btn-icon">↻</span> Re-run CI';

    // Deploy to Kubernetes (gated on CI)
    dom["btn-kube"].disabled = !ciDone || deployed || running || busy;
    dom["btn-kube"].classList.toggle("ready", ciDone && !deployed);
    dom["btn-kube"].innerHTML = deployed
      ? '<span class="btn-icon">✅</span> Deployed'
      : ciDone
        ? '<span class="btn-icon">☸️</span> Deploy to Kubernetes'
        : '<span class="btn-icon">☸️</span> Deploy to Kubernetes <span class="lock">🔒</span>';

    // Pause
    dom["btn-pause"].disabled = !running;
    dom["btn-pause"].innerHTML = paused
      ? '<span class="btn-icon">▶️</span> Resume'
      : '<span class="btn-icon">⏸️</span> Pause';

    // Cluster actions (only after deploy, when nothing else is animating)
    const live = deployed && !running && !busy;
    const st = KV.actions.getStatus();
    dom["btn-chaos"].disabled = !live;
    dom["btn-crash"].disabled = !live;
    dom["btn-nodefail"].disabled = !live;
    dom["btn-rolling"].disabled = !live;
    dom["btn-canary"].disabled = !live;
    dom["btn-rollback"].disabled = !live || st.version <= 1;
    dom["btn-scaleup"].disabled = !live || st.replicas >= st.max;
    dom["btn-scaledown"].disabled = !live || st.replicas <= st.min;
    dom["btn-config"].disabled = !live;
    dom["btn-namespaces"].disabled = !live;
    dom["btn-load"].disabled = !live;
    dom["actions-card"].classList.toggle("unlocked", deployed);
    dom["actions-hint"].textContent = deployed
      ? "Try these on your live cluster:"
      : "🔒 Deploy first to unlock live actions.";
  }

  function hideOverlay() {
    dom["overlay"].classList.add("hidden");
  }

  // ----- run one step of the scripted sequence -----
  async function runStep(i, token) {
    updateStepPanel(i);
    setProgress(i);
    addLog(KV.steps[i]);
    await KV.anim.runActions(KV.steps[i].actions, token, false);
  }

  function waitWhilePaused(token) {
    return new Promise((resolve) => {
      (function check() {
        if (token.cancelled || !paused) return resolve();
        requestAnimationFrame(check);
      })();
    });
  }

  // ----- play a contiguous range of steps -----
  async function playRange(from, to) {
    running = true;
    paused = false;
    const token = newToken();
    setControls();

    for (let i = from; i <= to; i++) {
      await waitWhilePaused(token);
      if (token.cancelled) break;
      await runStep(i, token);
      if (token.cancelled) break;
      currentStep = i;
      setProgress(i);
      await KV.anim.delay(380, token);
    }

    running = false;
    paused = false;
    return !token.cancelled;
  }

  // ----- phase 1: CI pipeline -----
  async function runCI() {
    if (running || busy) return;
    hideOverlay();
    if (stage !== "idle") reset(); // re-run from a clean slate
    const ok = await playRange(0, CI_END);
    if (ok) {
      stage = "ci";
      toast("✅ CI passed — “Deploy to Kubernetes” is now unlocked");
    }
    setControls();
  }

  // ----- phase 2: deploy into the cluster (only after CI) -----
  async function deployToKube() {
    if (running || busy || stage !== "ci") return;
    hideOverlay();
    const ok = await playRange(CI_END + 1, LAST);
    if (ok) {
      stage = "deployed";
      refreshStatus();
      toast("🎉 Deployed! Now try the Cluster actions →");
    }
    setControls();
  }

  function togglePause() {
    if (!running) return;
    paused = !paused;
    setControls();
  }

  // ----- run a one-off live cluster action -----
  async function runAction(fn) {
    if (running || busy || stage !== "deployed") return;
    busy = true;
    setControls();
    const token = newToken();
    KV.actions.setToken(token);
    try {
      await fn();
    } finally {
      busy = false;
      refreshStatus();
      setControls();
    }
  }

  // ----- reset -----
  function reset() {
    cancelActive();
    running = false;
    paused = false;
    busy = false;
    stage = "idle";
    currentStep = -1;
    KV.anim.reset();
    KV.actions.reset();
    dom["log"].innerHTML = "";
    resetPanel();
    refreshStatus();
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
    hidePopup();
  }
  function selectComponent(id) {
    const c = KV.components[id];
    if (!c) return;
    clearSelection();
    selectedId = id;
    const g = KV.diagram.compEl(id);
    if (g) g.classList.add("selected");

    // 1) update the side-panel inspector
    dom["detail-empty"].classList.add("hidden");
    dom["detail-body"].classList.remove("hidden");
    dom["detail-icon"].textContent = c.icon;
    dom["detail-name"].textContent = c.label;
    dom["detail-kind"].textContent = c.kind || c.group;
    dom["detail-desc"].textContent = c.desc;

    // 2) show a popup right next to the clicked component
    showPopup(c, g);
  }

  // ----- floating popup positioned beside the clicked component -----
  function showPopup(c, g) {
    const popup = dom["popup"];
    const wrap = document.querySelector(".svg-wrap");
    if (!popup || !wrap || !g) return;

    dom["popup-icon"].textContent = c.icon;
    dom["popup-name"].textContent = c.label;
    dom["popup-kind"].textContent = c.kind || c.group;
    dom["popup-desc"].textContent = c.desc;

    // make it measurable, then position it
    popup.classList.remove("hidden");
    const wrapRect = wrap.getBoundingClientRect();
    const compRect = g.getBoundingClientRect();
    const pw = popup.offsetWidth || 280;
    const ph = popup.offsetHeight || 160;
    const pad = 12;

    // prefer to the right of the component; flip left if it would overflow
    let left = compRect.right - wrapRect.left + pad;
    if (left + pw > wrapRect.width - 8) {
      left = compRect.left - wrapRect.left - pw - pad;
    }
    left = Math.max(8, Math.min(left, wrapRect.width - pw - 8));

    // vertically center on the component, clamped inside the stage
    let top = compRect.top - wrapRect.top + compRect.height / 2 - ph / 2;
    top = Math.max(8, Math.min(top, wrapRect.height - ph - 8));

    popup.style.left = left + "px";
    popup.style.top = top + "px";
    popup.classList.add("show");
  }

  function hidePopup() {
    const popup = dom["popup"];
    if (!popup) return;
    popup.classList.remove("show");
    popup.classList.add("hidden");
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
    dom["btn-ci"].addEventListener("click", runCI);
    dom["overlay-ci"].addEventListener("click", runCI);
    dom["btn-kube"].addEventListener("click", deployToKube);
    dom["btn-pause"].addEventListener("click", togglePause);
    dom["btn-reset"].addEventListener("click", reset);

    // popup close (× button + click outside + Escape)
    dom["popup-close"].addEventListener("click", clearSelection);
    document.addEventListener("click", (e) => {
      if (!selectedId) return;
      if (e.target.closest(".comp") || e.target.closest("#popup")) return;
      clearSelection();
    });

    // live cluster actions
    dom["btn-chaos"].addEventListener("click", () =>
      runAction(KV.actions.chaos),
    );
    dom["btn-crash"].addEventListener("click", () =>
      runAction(KV.actions.crash),
    );
    dom["btn-nodefail"].addEventListener("click", () =>
      runAction(KV.actions.nodeFailure),
    );
    dom["btn-rolling"].addEventListener("click", () =>
      runAction(KV.actions.rollingUpdate),
    );
    dom["btn-canary"].addEventListener("click", () =>
      runAction(KV.actions.canary),
    );
    dom["btn-rollback"].addEventListener("click", () =>
      runAction(KV.actions.rollback),
    );
    dom["btn-scaleup"].addEventListener("click", () =>
      runAction(KV.actions.scaleUp),
    );
    dom["btn-scaledown"].addEventListener("click", () =>
      runAction(KV.actions.scaleDown),
    );
    dom["btn-config"].addEventListener("click", () =>
      runAction(KV.actions.mountConfig),
    );
    dom["btn-namespaces"].addEventListener("click", () =>
      runAction(KV.actions.namespaces),
    );
    dom["btn-load"].addEventListener("click", () =>
      runAction(KV.actions.loadTest),
    );

    // speed
    dom["speed"].addEventListener("input", (e) => {
      const s = parseFloat(e.target.value);
      KV.anim.setSpeed(s);
      dom["speed-val"].textContent = s + "×";
    });
    // start a touch slower so the flow is easy to follow
    KV.anim.setSpeed(parseFloat(dom["speed"].value));
    dom["speed-val"].textContent = dom["speed"].value + "×";

    // keyboard shortcuts
    document.addEventListener("keydown", (e) => {
      const tag = (e.target.tagName || "").toLowerCase();
      if (tag === "input" || tag === "textarea") return;
      const k = e.key.toLowerCase();
      if (e.key === "Escape") {
        clearSelection();
        return;
      }
      if (e.key === " ") {
        // Space = primary action: run CI → deploy
        e.preventDefault();
        if (running) togglePause();
        else if (stage === "idle") runCI();
        else if (stage === "ci") deployToKube();
      } else if (k === "p") {
        e.preventDefault();
        togglePause();
      } else if (k === "r") {
        e.preventDefault();
        reset();
      }
    });

    resetPanel();
    refreshStatus();
    setControls();
  }

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", init);
  } else {
    init();
  }

  // expose a tiny API (actions.js uses log + toast)
  KV.app = { log: logLine, toast, reset, runCI, deployToKube };
})();

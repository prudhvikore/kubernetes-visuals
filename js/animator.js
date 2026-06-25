/* =====================================================================
   animator.js — turns step "actions" into motion.
   Exposes KV.anim with: setSpeed, runActions, reset, and primitives.
   Every awaitable accepts a `token` ({cancelled:bool}) so a Reset or a
   re-run can cleanly stop an in-flight animation.
   ===================================================================== */
window.KV = window.KV || {};

(function () {
  const el = KV.diagram.el;
  let speed = 1; // 1× by default; higher = faster
  const factor = () => 1 / speed;

  function setSpeed(s) {
    speed = s;
  }

  /* ----- timing ----- */
  function easeInOut(t) {
    return t < 0.5 ? 2 * t * t : 1 - Math.pow(-2 * t + 2, 2) / 2;
  }
  function delay(ms, token) {
    return new Promise((resolve) => {
      const start = performance.now();
      const target = ms * factor();
      (function tick(now) {
        if (token && token.cancelled) return resolve();
        if (now - start >= target) return resolve();
        requestAnimationFrame(tick);
      })(start);
    });
  }

  /* ----- highlight ----- */
  let highlighted = [];
  function clearHighlight() {
    highlighted.forEach((id) => {
      const g = KV.diagram.compEl(id);
      if (g) g.classList.remove("active");
    });
    highlighted = [];
  }
  function highlight(ids) {
    clearHighlight();
    ids.forEach((id) => {
      const g = KV.diagram.compEl(id);
      if (g) {
        g.classList.add("active");
        highlighted.push(id);
      }
    });
  }

  /* ----- state (working / done / pending / running) ----- */
  function setState(id, value) {
    const g = KV.diagram.compEl(id);
    if (!g) return;
    [...g.classList].forEach((c) => {
      if (c.startsWith("state-")) g.classList.remove(c);
    });
    if (value) g.classList.add("state-" + value);
  }

  /* ----- reveal "created" pods/containers ----- */
  function reveal(ids) {
    ids.forEach((id) => {
      const g = KV.diagram.compEl(id);
      if (g) g.classList.add("shown");
    });
  }

  /* ----- show / hide a single component (used by chaos & autoscaling) ----- */
  function setShown(id, on) {
    const g = KV.diagram.compEl(id);
    if (g) g.classList.toggle("shown", !!on);
  }

  /* ----- reveal structural links that have no packet of their own ----- */
  function revealLinks(pairs) {
    pairs.forEach(([f, t]) => {
      const p = KV.diagram.linkEl(f, t);
      if (p) p.classList.add("revealed");
    });
  }

  /* ----- is a creatable component currently alive on screen? ----- */
  function isShown(id) {
    const g = KV.diagram.compEl(id);
    return !!(
      g &&
      g.classList.contains("shown") &&
      !g.classList.contains("state-dead")
    );
  }

  /* ----- change a component's label text (e.g. image version) ----- */
  function setLabel(id, text) {
    const g = KV.diagram.compEl(id);
    if (!g) return;
    const t = g.querySelector(".comp-label");
    if (t) t.textContent = text;
  }

  /* ----- status badge text inside a pod ----- */
  function badge(id, text, cls) {
    const g = KV.diagram.compEl(id);
    if (!g) return;
    const b = g.querySelector('[data-role="badge"]');
    if (!b) return;
    b.textContent = text || "";
    b.setAttribute("class", "status-badge " + (cls || ""));
  }

  /* ----- pulse ----- */
  function pulse(ids) {
    ids.forEach((id) => {
      const g = KV.diagram.compEl(id);
      if (!g) return;
      g.classList.remove("pulse");
      void g.getBBox(); // reflow so the animation can replay
      g.classList.add("pulse");
      setTimeout(() => g.classList.remove("pulse"), 850);
    });
  }

  /* ----- a single travelling packet (follows the link curve if present) ----- */
  function sendPacket(opts, token) {
    return new Promise((resolve) => {
      const layer = document.getElementById("layer-packets");
      const color = KV.colors[opts.color] || opts.color || "#ffffff";

      // prefer animating along the existing link path for nice curves
      let path = KV.diagram.linkEl(opts.from, opts.to);
      let reverse = false;
      if (path) {
        const f = path.getAttribute("data-from");
        if (f !== opts.from) reverse = true;
        // reveal the link permanently the first time flow crosses it, then
        // glow it while the packet is travelling.
        path.classList.add("revealed");
        path.classList.add("active");
      }
      const a = KV.diagram.center(opts.from);
      const b = KV.diagram.center(opts.to);
      if (!a || !b) {
        resolve();
        return;
      }

      const total = path ? path.getTotalLength() : 0;
      const at = (t) => {
        if (path) {
          const L = reverse ? (1 - t) * total : t * total;
          const p = path.getPointAtLength(L);
          return { x: p.x, y: p.y };
        }
        return { x: a.x + (b.x - a.x) * t, y: a.y + (b.y - a.y) * t };
      };

      const g = el("g", { class: "packet" }, layer);
      el("circle", { r: 10, fill: color, "fill-opacity": 0.3 }, g);
      el("circle", { class: "packet-core", r: 5.5, fill: color }, g);
      if (opts.label) {
        const t = el("text", { class: "packet-label", y: -14 }, g);
        t.textContent = opts.label;
      }

      const dur = (opts.duration || 1000) * factor();
      const start = performance.now();
      function frame(now) {
        if (token && token.cancelled) {
          g.remove();
          if (path) path.classList.remove("active");
          return resolve();
        }
        let t = (now - start) / dur;
        if (t > 1) t = 1;
        const p = at(easeInOut(t));
        g.setAttribute("transform", `translate(${p.x}, ${p.y})`);
        if (t < 1) requestAnimationFrame(frame);
        else {
          g.remove();
          if (path) setTimeout(() => path.classList.remove("active"), 260);
          resolve();
        }
      }
      requestAnimationFrame(frame);
    });
  }

  function sendPackets(list, token) {
    return Promise.all(list.map((p) => sendPacket(p, token)));
  }

  /* ----- celebration confetti ----- */
  function celebrate() {
    const wrap = document.querySelector(".svg-wrap");
    if (!wrap) return;
    const colors = [
      "#2bd576",
      "#326ce5",
      "#b98bff",
      "#ffcf4a",
      "#36c5f0",
      "#ff5d6c",
    ];
    for (let i = 0; i < 90; i++) {
      const piece = document.createElement("div");
      piece.className = "confetti-piece";
      const size = 6 + Math.random() * 8;
      Object.assign(piece.style, {
        position: "absolute",
        top: "-20px",
        left: Math.random() * 100 + "%",
        width: size + "px",
        height: size * 0.5 + "px",
        background: colors[(Math.random() * colors.length) | 0],
        opacity: "0.95",
        borderRadius: "2px",
        pointerEvents: "none",
        zIndex: 6,
        animationDuration: 1.6 + Math.random() * 1.6 + "s",
        animationDelay: Math.random() * 0.4 + "s",
        transform: `rotate(${Math.random() * 360}deg)`,
      });
      wrap.appendChild(piece);
      setTimeout(() => piece.remove(), 3600);
    }
  }

  /* ----- run a list of actions; `instant` skips motion (used for scrubbing) ----- */
  async function runActions(actions, token, instant) {
    for (const act of actions) {
      if (token && token.cancelled) return;

      if (act.highlight) highlight(act.highlight);
      if (act.state) setState(act.state.id, act.state.value);
      if (act.reveal) reveal(act.reveal);
      if (act.revealLinks) revealLinks(act.revealLinks);
      if (act.badge) badge(act.badge.id, act.badge.text, act.badge.cls);
      if (act.pulse && !instant) pulse(act.pulse);
      if (act.celebrate && !instant) celebrate();

      if (!instant) {
        if (act.wait) await delay(act.wait, token);
        if (act.packet) await sendPacket(act.packet, token);
        if (act.packets) await sendPackets(act.packets, token);
      }
    }
  }

  /* ----- reset everything back to the starting state ----- */
  function reset() {
    clearHighlight();
    document.querySelectorAll(".comp").forEach((g) => {
      [...g.classList].forEach((c) => {
        if (
          c.startsWith("state-") ||
          c === "active" ||
          c === "pulse" ||
          c === "shown" ||
          c === "selected"
        ) {
          g.classList.remove(c);
        }
      });
      const b = g.querySelector('[data-role="badge"]');
      if (b) {
        b.textContent = "";
        b.setAttribute("class", "status-badge");
      }
      // restore the original label (rolling updates may have changed it)
      const id = g.dataset.id;
      const def = id && KV.components[id];
      if (def) {
        const t = g.querySelector(".comp-label");
        if (t) t.textContent = def.label;
      }
    });
    document.getElementById("layer-packets").innerHTML = "";
    document
      .querySelectorAll(".link.active, .link.revealed")
      .forEach((l) => l.classList.remove("active", "revealed"));
    document.querySelectorAll(".confetti-piece").forEach((c) => c.remove());
  }

  KV.anim = {
    setSpeed,
    runActions,
    reset,
    celebrate,
    highlight,
    clearHighlight,
    setState,
    reveal,
    revealLinks,
    setShown,
    isShown,
    setLabel,
    badge,
    pulse,
    sendPacket,
    sendPackets,
    delay,
  };
})();

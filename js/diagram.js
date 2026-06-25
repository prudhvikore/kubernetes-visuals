/* =====================================================================
   diagram.js — builds the SVG diagram from KV.zones / components / links.
   Exposes:
     KV.diagram.build()             → render everything once
     KV.diagram.center(id)          → {x,y} absolute center of a component
     KV.diagram.compEl(id)          → the <g> element for a component
     KV.diagram.linkEl(from,to)     → the link <path> (either direction)
   ===================================================================== */
window.KV = window.KV || {};

(function () {
  const SVGNS = "http://www.w3.org/2000/svg";

  /* small helper to create namespaced SVG elements */
  function el(tag, attrs, parent) {
    const e = document.createElementNS(SVGNS, tag);
    if (attrs) {
      for (const k in attrs) {
        if (attrs[k] !== undefined && attrs[k] !== null)
          e.setAttribute(k, attrs[k]);
      }
    }
    if (parent) parent.appendChild(e);
    return e;
  }

  const centers = {}; // id → {x, y}
  const compEls = {}; // id → <g>
  const linkEls = {}; // "from|to" → <path>

  function center(id) {
    return centers[id];
  }
  function compEl(id) {
    return compEls[id];
  }
  function linkEl(from, to) {
    return linkEls[from + "|" + to] || linkEls[to + "|" + from] || null;
  }

  /* ---- build a zone (big labelled container) ---- */
  function buildZone(layer, z) {
    const g = el(
      "g",
      { class: "zone zone-" + z.kind, "data-zone": z.id },
      layer,
    );
    el(
      "rect",
      { class: "zone-box", x: z.x, y: z.y, width: z.w, height: z.h, rx: 18 },
      g,
    );
    const label = el(
      "text",
      { class: "zone-label", x: z.x + 16, y: z.y + 24 },
      g,
    );
    label.textContent = z.label;
    if (z.sub) {
      // render the sub-label INLINE, just to the right of the label, so it
      // never collides with nested zones (e.g. the Control Plane box) below.
      let subX = z.x + 16 + (z.label.length * 8 + 18); // safe fallback
      try {
        const w = label.getComputedTextLength();
        if (w) subX = z.x + 16 + w + 14;
      } catch (e) {
        /* getComputedTextLength may throw if not yet laid out */
      }
      el("text", { class: "zone-sub", x: subX, y: z.y + 24 }, g).textContent =
        z.sub;
    }
  }

  /* ---- build one interactive component ---- */
  function buildComponent(layer, id, c) {
    const cx = c.x + c.w / 2;
    const cy = c.y + c.h / 2;
    centers[id] = { x: cx, y: cy };

    const cls = ["comp", "comp-" + c.group];
    if (c.creatable) cls.push("creatable");

    const g = el(
      "g",
      {
        class: cls.join(" "),
        id: "c-" + id,
        "data-id": id,
        transform: `translate(${c.x}, ${c.y})`,
        tabindex: "0",
        role: "button",
        "aria-label": c.label,
      },
      layer,
    );

    // inner group holds the visuals; reveal/scale animations target THIS,
    // so they never clash with the outer translate() transform on `g`.
    const inner = el("g", { class: "comp-inner" }, g);

    el(
      "rect",
      {
        class: "comp-box",
        x: 0,
        y: 0,
        width: c.w,
        height: c.h,
        rx: c.group === "container" ? 9 : 13,
      },
      inner,
    );

    // pods/containers: keep the icon+label near the top so a status badge fits below
    const isBox = c.group === "pod";
    const hasKind =
      c.kind && c.group !== "pod" && c.group !== "container";

    // Compute vertical positions. For boxes WITH a "kind" sub-label we lay
    // icon → label → kind out as a vertically-centered block with FIXED gaps,
    // so the three lines never collide regardless of the box height.
    let iconY, labelY, kindY;
    if (isBox) {
      iconY = 26;
      labelY = 44;
    } else if (hasKind) {
      const mid = c.h / 2;
      iconY = mid - 13; // icon uses dominant-baseline:middle
      labelY = mid + 9; // label baseline, ~22px below the icon centre
      kindY = mid + 24; // kind baseline, ~15px below the label
    } else {
      iconY = c.h * 0.4;
      labelY = c.h * 0.76;
    }

    el(
      "text",
      { class: "comp-icon", x: c.w / 2, y: iconY },
      inner,
    ).textContent = c.icon;
    el(
      "text",
      { class: "comp-label", x: c.w / 2, y: labelY },
      inner,
    ).textContent = c.label;

    if (hasKind) {
      el(
        "text",
        { class: "comp-sub", x: c.w / 2, y: kindY },
        inner,
      ).textContent = c.kind;
    }

    // placeholder for a status badge (filled in during the animation)
    const badge = el(
      "text",
      { class: "status-badge", x: c.w / 2, y: c.h - 12 },
      inner,
    );
    badge.setAttribute("data-role", "badge");

    compEls[id] = g;
    return g;
  }

  /* ---- build a topology link between two components ---- */
  function buildLink(layer, link) {
    const a = centers[link.from];
    const b = centers[link.to];
    if (!a || !b) return;

    // gentle curve: bow the line a little for readability
    const mx = (a.x + b.x) / 2;
    const my = (a.y + b.y) / 2;
    const dx = b.x - a.x;
    const dy = b.y - a.y;
    const len = Math.hypot(dx, dy) || 1;
    const bow = Math.min(40, len * 0.12);
    // perpendicular offset
    const ox = (-dy / len) * bow;
    const oy = (dx / len) * bow;

    const d = `M ${a.x} ${a.y} Q ${mx + ox} ${my + oy} ${b.x} ${b.y}`;
    const cls = "link" + (link.dashed ? " dashed" : "");
    const path = el(
      "path",
      { class: cls, d: d, "data-from": link.from, "data-to": link.to },
      layer,
    );
    linkEls[link.from + "|" + link.to] = path;
  }

  function build() {
    const zonesLayer = document.getElementById("layer-zones");
    const linksLayer = document.getElementById("layer-links");
    const compLayer = document.getElementById("layer-components");

    // 1. zones first (background)
    KV.zones.forEach((z) => buildZone(zonesLayer, z));

    // 2. components (so we know their centers)
    for (const id in KV.components)
      buildComponent(compLayer, id, KV.components[id]);

    // 3. links last (need centers) — drawn in their own under-component layer
    KV.links.forEach((l) => buildLink(linksLayer, l));
  }

  KV.diagram = { build, center, compEl, linkEl, el };
})();

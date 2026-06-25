/* =====================================================================
   actions.js — live "Cluster actions" you can trigger AFTER deploying:
     • chaos()        💥 kill a random Pod and watch Kubernetes self-heal
     • rollingUpdate() 🔄 ship a new image version with zero downtime
     • scaleUp()      📈 Horizontal Pod Autoscaler adds replicas
     • scaleDown()    📉 remove the extra replicas
     • loadTest()     ⚡ fire a burst of user traffic through the Ingress

   These build on the KV.anim primitives. They report progress through
   KV.app.log()/KV.app.toast() (wired up in app.js) and can be cancelled
   via a token handed in by the controller.
   ===================================================================== */
window.KV = window.KV || {};

KV.actions = (function () {
  const A = KV.anim;

  let version = 1; // current image version (1 → v1.0)
  let tok = null; // cancellation token, set by the controller

  const setToken = (t) => (tok = t);
  const cancelled = () => tok && tok.cancelled;
  const tag = () => "v" + version + ".0";

  const log = (msg, cls) => KV.app && KV.app.log && KV.app.log(msg, cls);
  const toast = (msg) => KV.app && KV.app.toast && KV.app.toast(msg);

  /* ---- which Pods are currently alive on screen ---- */
  const liveBase = () => KV.basePods.filter((id) => A.isShown(id));
  const liveScale = () => KV.scalePods.filter((id) => A.isShown(id));
  const liveAll = () => liveBase().concat(liveScale());

  function getStatus() {
    const replicas = liveAll().length;
    return {
      version,
      tag: tag(),
      replicas,
      min: KV.basePods.length, // 4
      max: KV.basePods.length + KV.scalePods.length, // 6
      healthy: KV.basePods.every((id) => A.isShown(id)),
    };
  }

  /* small helpers */
  const delay = (ms) => A.delay(ms, tok);
  const pkt = (o) => A.sendPacket(o, tok);

  /* =====================================================================
     💥 CHAOS — kill a random Pod, then let the controller recreate it.
     ===================================================================== */
  async function chaos() {
    const live = liveBase();
    if (!live.length) return;
    const victim = live[(Math.random() * live.length) | 0];
    const info = KV.podSet[victim];

    log(`💥 Chaos! Terminating ${victim}…`, "chaos");
    A.highlight([victim]);
    A.setState(victim, "dying");
    A.badge(victim, "Terminating", "pending");
    await delay(750);
    if (cancelled()) return;

    // the Pod (and its container) disappear
    A.setShown(info.cont, false);
    A.setState(victim, "dead");
    A.setShown(victim, false);
    A.badge(victim, "", "");
    log(`Pod ${victim} died. The controller noticed the gap ✋`, "chaos");
    await delay(350);
    if (cancelled()) return;

    // reconcile: controller asks the API server to restore desired state
    A.highlight(["controller", "apiserver"]);
    await pkt({
      from: "controller",
      to: "apiserver",
      color: "manifest",
      label: "reconcile",
    });
    if (cancelled()) return;

    // recreate the Pod → Pending again
    A.setState(victim, "");
    A.setShown(victim, true);
    A.setState(victim, "pending");
    A.badge(victim, "Pending", "pending");
    log(`Recreating ${victim} → scheduling + pulling image…`, "chaos");

    A.highlight(["scheduler", info.kubelet]);
    await pkt({
      from: "scheduler",
      to: info.kubelet,
      color: "manifest",
      label: "assign",
    });
    if (cancelled()) return;
    A.highlight(["registry", info.kubelet, victim]);
    await pkt({
      from: "registry",
      to: info.kubelet,
      color: "image",
      label: "image",
    });
    if (cancelled()) return;

    // container back, Pod Running again
    if (version > 1) A.setLabel(info.cont, "app " + tag());
    A.setShown(info.cont, true);
    A.setState(info.cont, "running");
    A.pulse([victim]);
    A.setState(victim, "running");
    A.badge(victim, "Running", "running");
    log(`✅ Self-healed: ${victim} is Running again`, "chaos");
    A.clearHighlight();
  }

  /* =====================================================================
     🔄 ROLLING UPDATE — replace Pods one at a time, no downtime.
     ===================================================================== */
  async function rollingUpdate() {
    version++;
    const t = tag();
    log(`🔄 Rolling update → image ${t}`, "update");

    // build & push the new image first
    A.highlight(["image", "registry"]);
    A.setState("image", "working");
    await pkt({ from: "image", to: "registry", color: "image", label: t });
    A.setState("image", "done");
    if (cancelled()) return;

    const pods = liveAll();
    for (const pod of pods) {
      if (cancelled()) return;
      const info = KV.podSet[pod];
      A.setState(pod, "pending");
      A.badge(pod, "Updating", "pending");
      A.highlight(["registry", info.kubelet, pod]);
      await pkt({
        from: "registry",
        to: info.kubelet,
        color: "image",
        label: t,
      });
      if (cancelled()) return;

      // swap the container to the new version
      A.setLabel(info.cont, "app " + t);
      A.setState(info.cont, "running");
      A.pulse([pod]);
      A.setState(pod, "running");
      A.badge(pod, "Running", "running");
      await delay(300);
    }
    log(`✅ All Pods updated to ${t} with zero downtime`, "update");
    A.clearHighlight();
  }

  /* =====================================================================
     📈 SCALE UP — Horizontal Pod Autoscaler adds replicas under load.
     ===================================================================== */
  async function scaleUp() {
    const next = KV.scalePods.filter((id) => !A.isShown(id));
    if (!next.length) {
      toast("Already at max replicas (6) 📈");
      return;
    }
    log("📈 HPA: CPU high → adding replicas", "scale");

    for (const pod of next) {
      if (cancelled()) return;
      const info = KV.podSet[pod];
      A.setShown(pod, true);
      A.setState(pod, "pending");
      A.badge(pod, "Pending", "pending");
      A.highlight(["controller", info.kubelet, pod]);
      await pkt({
        from: "controller",
        to: info.kubelet,
        color: "manifest",
        label: "+1 replica",
      });
      if (cancelled()) return;
      await pkt({
        from: "registry",
        to: info.kubelet,
        color: "image",
        label: "image",
      });
      if (cancelled()) return;

      if (version > 1) A.setLabel(info.cont, "app " + tag());
      A.setShown(info.cont, true);
      A.setState(info.cont, "running");
      A.pulse([pod]);
      A.setState(pod, "running");
      A.badge(pod, "Running", "running");
      await delay(250);
    }
    log(`✅ Scaled out to ${getStatus().replicas} replicas`, "scale");
    A.clearHighlight();
  }

  /* =====================================================================
     📉 SCALE DOWN — remove the extra replicas when load drops.
     ===================================================================== */
  async function scaleDown() {
    const live = liveScale().reverse();
    if (!live.length) {
      toast("Already at minimum (4 replicas) 📉");
      return;
    }
    log("📉 Load dropped → removing replicas", "scale");

    for (const pod of live) {
      if (cancelled()) return;
      const info = KV.podSet[pod];
      A.highlight([pod]);
      A.setState(pod, "dying");
      A.badge(pod, "Draining", "pending");
      await delay(500);
      if (cancelled()) return;
      A.setShown(info.cont, false);
      A.setShown(pod, false);
      A.setState(pod, "");
      A.badge(pod, "", "");
      await delay(150);
    }
    log(`✅ Scaled back to ${getStatus().replicas} replicas`, "scale");
    A.clearHighlight();
  }

  /* =====================================================================
     ⚡ LOAD TEST — stream user requests through Ingress → Service → Pods.
     ===================================================================== */
  async function loadTest() {
    const pods = liveAll();
    if (!pods.length) return;
    log("⚡ Load test: streaming traffic through the Ingress", "serve");
    A.highlight(["user", "ingress", "service"]);

    const requests = 16;
    for (let i = 0; i < requests; i++) {
      if (cancelled()) break;
      const target = pods[i % pods.length];
      // fire a request as a little relay; don't await the whole chain so
      // multiple requests overlap into a satisfying stream
      pkt({ from: "user", to: "ingress", color: "traffic", label: "" });
      setTimeout(
        () =>
          !cancelled() &&
          pkt({ from: "ingress", to: "service", color: "traffic", label: "" }),
        130,
      );
      setTimeout(
        () =>
          !cancelled() &&
          pkt({ from: "service", to: target, color: "traffic", label: "" }),
        280,
      );
      await delay(110);
    }
    await delay(500);
    log("✅ Every request was load-balanced to a healthy Pod", "serve");
    A.clearHighlight();
    if (getStatus().replicas < getStatus().max) {
      toast("Tip: traffic is high — try 📈 Scale up!");
    }
  }

  function reset() {
    version = 1;
  }

  return {
    setToken,
    getStatus,
    chaos,
    rollingUpdate,
    scaleUp,
    scaleDown,
    loadTest,
    reset,
  };
})();

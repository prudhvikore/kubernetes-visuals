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
  let restarts = 0; // total container restarts (liveness probe)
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

  /* =====================================================================
     🐛 CRASH (liveness probe) — a container crashes and the Kubelet
     restarts it IN PLACE. Unlike "Kill a Pod", the Pod object survives;
     only the container is restarted (the restart counter ticks up).
     ===================================================================== */
  async function crash() {
    const live = liveAll();
    if (!live.length) return;
    const victim = live[(Math.random() * live.length) | 0];
    const info = KV.podSet[victim];
    restarts++;

    log(`🐛 ${victim}: liveness probe failed → CrashLoopBackOff`, "chaos");
    A.highlight([victim]);
    A.setState(info.cont, "crashed");
    A.setState(victim, "dying");
    A.badge(victim, "CrashLoop", "pending");
    await delay(800);
    if (cancelled()) return;

    // the Kubelet restarts the container in place — no rescheduling
    log(`${info.kubelet} restarting container (no reschedule)`, "chaos");
    A.highlight([info.kubelet, victim]);
    A.setState(info.cont, "");
    await delay(350);
    if (cancelled()) return;

    A.setState(info.cont, "running");
    A.pulse([victim]);
    A.setState(victim, "running");
    A.badge(victim, "Running ↻" + restarts, "running");
    log(`✅ ${victim} recovered — restarts: ${restarts}`, "chaos");
    A.clearHighlight();
  }

  /* =====================================================================
     ⏪ ROLLBACK — undo the last rolling update, back to the previous image
     version, Pod-by-Pod (the classic `kubectl rollout undo`).
     ===================================================================== */
  async function rollback() {
    if (version <= 1) {
      toast("Nothing to roll back — already at v1.0 ⏪");
      return;
    }
    version--;
    const t = tag();
    log(`⏪ Rollback → previous image ${t}`, "update");

    const pods = liveAll();
    for (const pod of pods) {
      if (cancelled()) return;
      const info = KV.podSet[pod];
      A.setState(pod, "pending");
      A.badge(pod, "Rolling back", "pending");
      A.highlight(["registry", info.kubelet, pod]);
      await pkt({
        from: "registry",
        to: info.kubelet,
        color: "image",
        label: t,
      });
      if (cancelled()) return;

      A.setLabel(info.cont, version > 1 ? "app " + t : "app");
      A.setState(info.cont, "running");
      A.pulse([pod]);
      A.setState(pod, "running");
      A.badge(pod, "Running", "running");
      await delay(280);
    }
    log(`✅ Rolled back to ${t}`, "update");
    A.clearHighlight();
  }

  /* =====================================================================
     🔐 MOUNT CONFIG — mount a ConfigMap + Secret into every live Pod.
     ===================================================================== */
  async function mountConfig() {
    const pods = liveAll();
    if (!pods.length) return;
    log("🔐 Mounting ConfigMap + Secret into Pods", "config");
    A.highlight(["config", ...pods]);

    for (const pod of pods) {
      if (cancelled()) return;
      await pkt({ from: "config", to: pod, color: "config", label: "mount" });
    }
    if (cancelled()) return;
    pods.forEach((p) => A.badge(p, "Configured", "running"));
    await delay(650);
    pods.forEach((p) => A.badge(p, "Running", "running"));
    log("✅ Config & Secrets mounted as env vars / files", "config");
    A.clearHighlight();
  }

  /* =====================================================================
     🗂️ NAMESPACES — show how workloads are isolated into namespaces.
     (Illustrative: label Node-1 Pods as "prod", Node-2 Pods as "staging".)
     ===================================================================== */
  async function namespaces() {
    const pods = liveAll();
    if (!pods.length) return;
    log("🗂️ Organizing workloads into namespaces", "config");

    for (const pod of pods) {
      if (cancelled()) return;
      const ns = KV.podSet[pod].node === "node1" ? "prod" : "staging";
      A.highlight([pod]);
      A.badge(pod, "ns:" + ns, "ns");
      A.pulse([pod]);
      await delay(280);
    }
    if (cancelled()) return;
    log(
      "✅ 'prod' & 'staging' namespaces isolate names, quotas & RBAC",
      "config",
    );
    toast("🗂️ Namespaces split one cluster into virtual clusters");
    await delay(1300);
    liveAll().forEach((p) => A.badge(p, "Running", "running"));
    A.clearHighlight();
  }

  /* =====================================================================
     🔌 NODE FAILURE — a whole Worker Node goes down; its Pods are lost,
     traffic shifts to the healthy node, then Pods are rescheduled.
     ===================================================================== */
  async function nodeFailure() {
    const nodeId = "node1";
    const kubelet = "kubelet1";
    const lost = Object.keys(KV.podSet).filter(
      (p) => KV.podSet[p].node === nodeId && A.isShown(p),
    );
    if (!lost.length) {
      toast("No live Pods on Worker Node 1");
      return;
    }

    log("🔌 Node failure! Worker Node 1 is NotReady", "chaos");
    A.highlight([kubelet, ...lost]);
    A.setState(kubelet, "dying");
    lost.forEach((p) => {
      A.setState(p, "dying");
      A.badge(p, "NodeLost", "pending");
    });
    await delay(950);
    if (cancelled()) return;

    // the node and all its Pods go down
    lost.forEach((p) => {
      A.setShown(KV.podSet[p].cont, false);
      A.setShown(p, false);
      A.setState(p, "");
      A.badge(p, "", "");
    });
    A.setState(kubelet, "dead");
    log("Pods on Node 1 lost — traffic shifts to Node 2 🟢", "chaos");
    await delay(300);
    if (cancelled()) return;

    // surviving node keeps serving
    const survivors = liveBase();
    A.highlight(["service", ...survivors]);
    for (let i = 0; i < 4; i++) {
      if (cancelled()) return;
      survivors.forEach((s) =>
        pkt({ from: "service", to: s, color: "traffic", label: "" }),
      );
      await delay(280);
    }
    if (cancelled()) return;

    // node recovers → controller reschedules the lost Pods
    log("♻️ Node recovered — rescheduling lost Pods", "chaos");
    A.setState(kubelet, "");
    for (const p of lost) {
      if (cancelled()) return;
      const info = KV.podSet[p];
      A.setShown(p, true);
      A.setState(p, "pending");
      A.badge(p, "Pending", "pending");
      A.highlight(["scheduler", kubelet, p]);
      await pkt({
        from: "registry",
        to: kubelet,
        color: "image",
        label: "image",
      });
      if (cancelled()) return;
      if (version > 1) A.setLabel(info.cont, "app " + tag());
      A.setShown(info.cont, true);
      A.setState(info.cont, "running");
      A.pulse([p]);
      A.setState(p, "running");
      A.badge(p, "Running", "running");
      await delay(260);
    }
    log("✅ All Pods rescheduled — cluster healthy again", "chaos");
    A.clearHighlight();
  }

  /* =====================================================================
     🐤 CANARY — roll the new version out to ONE Pod first, send it a
     slice of traffic, then promote to the rest if it stays healthy.
     ===================================================================== */
  async function canary() {
    const pods = liveAll();
    if (!pods.length) return;
    version++;
    const t = tag();
    const canaryPod = pods[0];
    const info = KV.podSet[canaryPod];

    log(`🐤 Canary: building ${t}`, "update");
    A.highlight(["image", "registry"]);
    A.setState("image", "working");
    await pkt({ from: "image", to: "registry", color: "image", label: t });
    A.setState("image", "done");
    if (cancelled()) return;

    // update only the canary Pod
    A.setState(canaryPod, "pending");
    A.badge(canaryPod, "Canary", "pending");
    A.highlight(["registry", info.kubelet, canaryPod]);
    await pkt({ from: "registry", to: info.kubelet, color: "image", label: t });
    if (cancelled()) return;
    A.setLabel(info.cont, "app " + t);
    A.setState(info.cont, "running");
    A.pulse([canaryPod]);
    A.setState(canaryPod, "running");
    A.badge(canaryPod, "Canary " + t, "running");
    log(`Canary ${canaryPod} on ${t} — sending it ~20% of traffic`, "update");

    // a slice of traffic, the canary gets a share
    A.highlight(["service", ...pods]);
    for (let i = 0; i < 8; i++) {
      if (cancelled()) return;
      const target = i % 5 === 0 ? canaryPod : pods[i % pods.length];
      pkt({ from: "service", to: target, color: "traffic", label: "" });
      await delay(230);
    }
    await delay(400);
    if (cancelled()) return;

    // healthy → promote to the rest
    log("✅ Canary healthy → promoting to all Pods", "update");
    for (const pod of pods) {
      if (pod === canaryPod) continue;
      if (cancelled()) return;
      const pinfo = KV.podSet[pod];
      A.setState(pod, "pending");
      A.badge(pod, "Updating", "pending");
      A.highlight(["registry", pinfo.kubelet, pod]);
      await pkt({
        from: "registry",
        to: pinfo.kubelet,
        color: "image",
        label: t,
      });
      if (cancelled()) return;
      A.setLabel(pinfo.cont, "app " + t);
      A.setState(pinfo.cont, "running");
      A.pulse([pod]);
      A.setState(pod, "running");
      A.badge(pod, "Running", "running");
      await delay(260);
    }
    A.badge(canaryPod, "Running", "running");
    log(`🎉 Promotion complete — all Pods on ${t}`, "update");
    A.clearHighlight();
  }

  function reset() {
    version = 1;
    restarts = 0;
  }

  return {
    setToken,
    getStatus,
    chaos,
    crash,
    rollingUpdate,
    rollback,
    scaleUp,
    scaleDown,
    loadTest,
    mountConfig,
    namespaces,
    nodeFailure,
    canary,
    reset,
  };
})();

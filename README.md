# ☸️ Kubernetes Visuals — Interactive Deployment Flow

An **interactive, animated** visualization that shows how an application travels from a
developer's laptop, through a **CI/CD pipeline**, and into a running **Kubernetes cluster** —
all the way from **Ingress to Storage**.

Click the big **🚀 Deploy** button and watch the whole journey happen step‑by‑step:

1. **CI** — commit → build → test → package a container image → push to a registry.
2. **CD / Kubernetes** — `kubectl apply` → API Server → etcd → Controller → Scheduler.
3. **Run** — Kubelet **pulls the image**, the runtime **creates containers & Pods**, Pods go **Running**.
4. **Serve** — Service load‑balances, **Ingress** routes external traffic, **Persistent Volumes** mount storage.

The flow is **gated like the real world**: first you **🚀 Run CI**, and only once CI is green
does the **☸️ Deploy to Kubernetes** button unlock. After deploying, keep playing with your
**live cluster** — 💥 kill a Pod and watch it **self‑heal**, � survive a **node failure**,
�🔄 ship a **rolling update** or 🐤 **canary**, 📈 **autoscale** with the HPA, 🔐 mount a
**ConfigMap/Secret**, split into 🗂️ **namespaces**, or ⚡ fire a **load test**.

Every box (Developer, Registry, API Server, Scheduler, Kubelet, Pod, Container, Service,
Ingress, Persistent Volume, …) is **clickable** with a plain‑English explanation, so anyone
can understand what each piece does.

> 💡 **Tip:** the whole thing is one self-contained web page — open `index.html` and press **🚀 Deploy**.

---

## ✨ Features

- 🔐 **Gated two‑phase flow** — **Run CI** first; **Deploy to Kubernetes** only unlocks after CI passes.
- 🚀 **Animated deployment** of the full CI → CD → Run → Serve journey.
- 🎮 **Live cluster actions** you can trigger after deploying:
  - 💥 **Kill a Pod** → the controller notices and **self‑heals** it back to Running.
  - 🔥 **Crash a container** → a liveness probe fails (CrashLoopBackOff) and the Kubelet **restarts it in place** (the restart counter ticks up).
  - � **Node failure** → a whole Worker Node goes _NotReady_; its Pods are lost, traffic shifts to the healthy node, then the controller **reschedules** the Pods once it recovers.
  - �🔄 **Rolling update** → ships a new image version (`v2.0`) Pod‑by‑Pod with zero downtime.
  - 🐤 **Canary deploy** → rolls the new version to **one Pod first**, sends it ~20% of traffic, then **promotes** to the rest if it stays healthy.
  - ⏪ **Rollback** → undo the last update (`kubectl rollout undo`) back to the previous image.
  - 📈 **Scale up / 📉 down** → the Horizontal Pod Autoscaler adds/removes replicas.
  - 🔐 **Mount config** → mounts a **ConfigMap + Secret** into every Pod as env vars / files.
  - 🗂️ **Namespaces** → isolates workloads into separate **`prod` / `staging`** namespaces.
  - ⚡ **Load test** → streams user traffic through the Ingress and load‑balances it.
- 📊 **Live status chips** — current image version, replica count, and health.
-  **Live state changes** — Pods start _Pending_ (dashed), containers are _created_, then turn _Running_ (green).
- ✈️ **Animated "packets"** show code, manifests, images and traffic moving between components.
- 🖱️ **Click any component** to read a short, beginner‑friendly description.
- ⏯️ **Player controls** — Pause/Resume, Reset, and a Speed slider.
- ⌨️ **Keyboard shortcuts** — `Space` run CI → deploy, `P` pause, `R` reset.
- 📱 **Responsive** SVG that scales to any screen. **No build step, no dependencies.**

---

## 🎮 How to use it

1. Press **🚀 Run CI** — watch the pipeline build, test, package and push the image.
2. The **☸️ Deploy to Kubernetes** button now glows green — click it to deploy into the cluster.
3. Once deployed, the **Cluster actions** panel unlocks. Try **💥 Kill a Pod**, **� Node failure**,
   **�🔄 Rolling update**, **🐤 Canary deploy**, **📈 Scale up / 📉 down**, **🔐 Mount config**,
   **🗂️ Namespaces**, or **⚡ Load test**.
4. Hit **↻ Reset** any time to start over.

---

## 🚀 Run it

The app is plain HTML/CSS/JS (no frameworks). You can run it two ways:

### Option A — just open the file

Double‑click `index.html`, or in VS Code right‑click it → **Open with Live Server**.

### Option B — local web server (recommended)

```bash
# with Node installed
npm start
# then open the printed URL (http://localhost:3000)
```

or with Python:

```bash
python3 -m http.server 3000
# open http://localhost:3000
```

---

## 🗺️ What you're looking at

| Area                 | Components                                              |
| -------------------- | ------------------------------------------------------- |
| **CI / CD Pipeline** | Developer → Git → Build → Test → Build Image → Registry |
| **Control Plane**    | etcd · API Server · Scheduler · Controller Manager      |
| **Worker Nodes**     | Kubelet · kube‑proxy · Pods · Containers                |
| **Networking**       | External User · Ingress · Service                       |
| **Config & Storage** | ConfigMap · Secret · Persistent Volume                  |

---

## 📁 Project structure

```
kubernetes-visuals/
├── index.html        # Page layout + controls
├── css/
│   └── styles.css     # Theme, animations, responsive layout
├── js/
│   ├── data.js        # Components, zones, links & the step-by-step script
│   ├── diagram.js     # Builds the SVG diagram from data
│   ├── animator.js    # Packet travel, highlights, state changes
│   ├── actions.js     # Live cluster actions: chaos, crash, node failure, rolling update, canary, scaling, config, namespaces, load test
│   └── app.js         # Controller: gated CI→Deploy flow, click-to-inspect, status
└── package.json       # Optional dev server script
```

---

## 🧠 The flow, in one glance

```
Dev ──code──▶ Git ──▶ Build ──▶ Test ──▶ Image ──▶ Registry
                                                       │ (image pull)
 kubectl apply                                         ▼
   │                                            ┌──────────────┐
   ▼                                            │   Kubelet    │
API Server ─▶ etcd                              │   creates    │
   │  ▲                                          │ Pods + 📦    │
   │  └── Controller (ReplicaSet → Pods)         └──────────────┘
   ▼
Scheduler ─▶ assigns Pods to Nodes ─▶ Pods Running 🟢
                                          ▲
User ─▶ Ingress ─▶ Service ───────────────┘   Persistent Volume ─▶ Pods
```

---

## 🤝 Contributing

PRs welcome! The diagram and the whole story are **data‑driven** in `js/data.js`, so you can
change the topology or narration without touching the engine. Ideas for next steps: multiple
namespaces, a ConfigMap/Secret mount animation, node‑failure & rescheduling, or a canary
deployment strategy.

## 📄 License

MIT

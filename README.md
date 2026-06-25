# ☸️ Kubernetes Visuals — Interactive Deployment Flow

An **interactive, animated** visualization that shows how an application travels from a
developer's laptop, through a **CI/CD pipeline**, and into a running **Kubernetes cluster** —
all the way from **Ingress to Storage**.

Click the big **🚀 Deploy** button and watch the whole journey happen step‑by‑step:

1. **CI** — commit → build → test → package a container image → push to a registry.
2. **CD / Kubernetes** — `kubectl apply` → API Server → etcd → Controller → Scheduler.
3. **Run** — Kubelet **pulls the image**, the runtime **creates containers & Pods**, Pods go **Running**.
4. **Serve** — Service load‑balances, **Ingress** routes external traffic, **Persistent Volumes** mount storage.

Every box (Developer, Registry, API Server, Scheduler, Kubelet, Pod, Container, Service,
Ingress, Persistent Volume, …) is **clickable** with a plain‑English explanation, so anyone
can understand what each piece does.

> 💡 **Tip:** the whole thing is one self-contained web page — open `index.html` and press **🚀 Deploy**.

---

## ✨ Features

- 🚀 **One‑click Deploy** that animates the full CI → CD → Run → Serve flow.
- 🟢 **Live state changes** — Pods start _Pending_ (dashed), containers are _created_, then turn _Running_ (green).
- ✈️ **Animated "packets"** show code, manifests, images and traffic moving between components.
- 🖱️ **Click any component** to read a short, beginner‑friendly description.
- ⏯️ **Player controls** — Play, Pause, Step forward/back, Reset, and a Speed slider.
- ⌨️ **Keyboard shortcuts** — `Space` play/pause, `→`/`←` step, `R` reset.
- 📱 **Responsive** SVG that scales to any screen. **No build step, no dependencies.**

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
| **Storage**          | Persistent Volume                                       |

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
│   └── app.js         # Controller: buttons, player, click-to-inspect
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

PRs welcome! Ideas: add HPA/auto‑scaling animation, rolling updates, multiple namespaces,
or a "chaos" button that kills a Pod and shows self‑healing.

## 📄 License

MIT

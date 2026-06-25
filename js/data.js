/* =====================================================================
   data.js — the single source of truth for the diagram & the story.
   Everything is plain data so it's easy to read, tweak and extend.
   Coordinates are in the SVG viewBox space (0 0 1280 940).
   ===================================================================== */
window.KV = window.KV || {};

/* Colors reused by packets (kept in sync with css variables) */
KV.colors = {
  code: "#58a6ff",
  image: "#b98bff",
  traffic: "#2bd576",
  storage: "#36c5f0",
  manifest: "#ffcf4a",
  config: "#ff7eb6",
};

/* ---------------------------------------------------------------------
   ZONES — the big labelled containers drawn behind everything.
   --------------------------------------------------------------------- */
KV.zones = [
  {
    id: "cicd",
    kind: "cicd",
    label: "① CI / CD Pipeline",
    x: 20,
    y: 44,
    w: 1240,
    h: 112,
  },
  {
    id: "cluster",
    kind: "cluster",
    label: "Kubernetes Cluster",
    sub: "☸️ where your app actually runs",
    x: 26,
    y: 214,
    w: 1228,
    h: 548,
  },
  {
    id: "controlplane",
    kind: "controlplane",
    label: "Control Plane",
    sub: "the brain — makes decisions",
    x: 58,
    y: 252,
    w: 744,
    h: 132,
  },
  {
    id: "node1",
    kind: "node",
    label: "Worker Node 1",
    sub: "a machine that runs Pods",
    x: 64,
    y: 432,
    w: 468,
    h: 300,
  },
  {
    id: "node2",
    kind: "node",
    label: "Worker Node 2",
    sub: "a machine that runs Pods",
    x: 556,
    y: 432,
    w: 468,
    h: 300,
  },
];

/* ---------------------------------------------------------------------
   COMPONENTS — every interactive box on the diagram.
   group → drives styling. creatable:true → starts hidden, "born" during deploy.
   --------------------------------------------------------------------- */
KV.components = {
  /* ---- CI / CD pipeline ---- */
  dev: {
    group: "cicd",
    icon: "👩‍💻",
    label: "Developer",
    kind: "You",
    x: 38,
    y: 76,
    w: 150,
    h: 64,
    desc: "Where it all begins. A developer writes application code and commits it to version control (Git).",
  },
  git: {
    group: "cicd",
    icon: "🌿",
    label: "Git Repo",
    kind: "Source control",
    x: 232,
    y: 76,
    w: 150,
    h: 64,
    desc: "The Git repository (GitHub / GitLab) stores your source code and triggers the CI pipeline on every push.",
  },
  build: {
    group: "cicd",
    icon: "🔧",
    label: "CI Build",
    kind: "Pipeline stage",
    x: 426,
    y: 76,
    w: 150,
    h: 64,
    desc: "The CI server compiles/builds your application and installs its dependencies into a reproducible artifact.",
  },
  test: {
    group: "cicd",
    icon: "🧪",
    label: "Run Tests",
    kind: "Pipeline stage",
    x: 620,
    y: 76,
    w: 150,
    h: 64,
    desc: "Automated tests run to make sure the new code works and didn't break anything before it ships.",
  },
  image: {
    group: "cicd",
    icon: "📦",
    label: "Build Image",
    kind: "Docker build",
    x: 814,
    y: 76,
    w: 150,
    h: 64,
    desc: "Your app is packaged into an immutable container image — code + runtime + libraries, all in one box.",
  },
  registry: {
    group: "cicd",
    icon: "🗄️",
    label: "Registry",
    kind: "Image store",
    x: 1008,
    y: 76,
    w: 150,
    h: 64,
    desc: "The container registry (Docker Hub, ECR, GHCR…) stores versioned images that Kubernetes nodes can pull.",
  },

  /* ---- Networking / traffic ---- */
  user: {
    group: "traffic",
    icon: "🌐",
    label: "End User",
    kind: "Internet",
    x: 1064,
    y: 150,
    w: 178,
    h: 58,
    desc: "A real user out on the internet sends an HTTP(S) request to reach your application.",
  },
  ingress: {
    group: "traffic",
    icon: "🚪",
    label: "Ingress",
    kind: "L7 router",
    x: 1064,
    y: 268,
    w: 178,
    h: 58,
    desc: "The Ingress is the cluster's front door. It routes external HTTP(S) traffic to the right Service based on host/path rules (and often handles TLS).",
  },
  service: {
    group: "traffic",
    icon: "🔀",
    label: "Service",
    kind: "Load balancer",
    x: 1064,
    y: 350,
    w: 178,
    h: 58,
    desc: "A Service gives your Pods one stable IP + DNS name and load-balances requests across all the healthy Pods behind it.",
  },

  /* ---- Control plane ---- */
  etcd: {
    group: "control",
    icon: "🗃️",
    label: "etcd",
    kind: "Key-value store",
    x: 78,
    y: 296,
    w: 150,
    h: 64,
    desc: "etcd is the cluster's memory — a consistent key-value store holding the entire desired & current state of the cluster.",
  },
  apiserver: {
    group: "control",
    icon: "🛡️",
    label: "API Server",
    kind: "Front door",
    x: 248,
    y: 296,
    w: 176,
    h: 64,
    desc: "The API Server is the front door of the control plane. Every request — kubectl, controllers, kubelets — goes through it. It validates and stores state in etcd.",
  },
  scheduler: {
    group: "control",
    icon: "📐",
    label: "Scheduler",
    kind: "Placement",
    x: 444,
    y: 296,
    w: 160,
    h: 64,
    desc: "The Scheduler watches for Pods that have no node yet and picks the best node for each, based on available CPU/memory and constraints.",
  },
  controller: {
    group: "control",
    icon: "🔄",
    label: "Controllers",
    kind: "Reconcilers",
    x: 624,
    y: 296,
    w: 160,
    h: 64,
    desc: "Controllers run endless reconciliation loops to make reality match the desired state — e.g. the Deployment controller creates a ReplicaSet, which creates Pods.",
  },

  /* ---- Node 1 agents ---- */
  kubelet1: {
    group: "agent",
    icon: "⚙️",
    label: "Kubelet",
    kind: "Node agent",
    x: 86,
    y: 458,
    w: 150,
    h: 62,
    desc: "The Kubelet is the agent on each node. It talks to the API server, pulls images, starts containers, and constantly reports Pod health.",
  },
  kproxy1: {
    group: "agent",
    icon: "🧭",
    label: "kube-proxy",
    kind: "Node network",
    x: 360,
    y: 458,
    w: 150,
    h: 62,
    desc: "kube-proxy programs the node's network rules so traffic to a Service is forwarded to one of its Pods.",
  },
  pod1a: {
    group: "pod",
    icon: "📦",
    label: "Pod",
    kind: "Smallest unit",
    x: 78,
    y: 540,
    w: 140,
    h: 176,
    creatable: true,
    desc: "A Pod is the smallest deployable unit in Kubernetes — one or more containers that share the same network and storage.",
  },
  pod1b: {
    group: "pod",
    icon: "📦",
    label: "Pod",
    kind: "Smallest unit",
    x: 226,
    y: 540,
    w: 140,
    h: 176,
    creatable: true,
    desc: "A Pod is the smallest deployable unit in Kubernetes — one or more containers that share the same network and storage.",
  },
  cont1a: {
    group: "container",
    icon: "🚀",
    label: "app",
    kind: "Container",
    x: 94,
    y: 600,
    w: 108,
    h: 88,
    creatable: true,
    desc: "The container runs your actual application image in an isolated process with its own filesystem.",
  },
  cont1b: {
    group: "container",
    icon: "🚀",
    label: "app",
    kind: "Container",
    x: 242,
    y: 600,
    w: 108,
    h: 88,
    creatable: true,
    desc: "The container runs your actual application image in an isolated process with its own filesystem.",
  },
  pod1c: {
    group: "pod",
    icon: "📦",
    label: "Pod",
    kind: "Replica (HPA)",
    x: 374,
    y: 540,
    w: 140,
    h: 176,
    creatable: true,
    desc: "An extra Pod replica created by the Horizontal Pod Autoscaler (HPA) when load rises. Adding replicas spreads traffic across more Pods.",
  },
  cont1c: {
    group: "container",
    icon: "🚀",
    label: "app",
    kind: "Container",
    x: 390,
    y: 600,
    w: 108,
    h: 88,
    creatable: true,
    desc: "The container runs your actual application image in an isolated process with its own filesystem.",
  },

  /* ---- Node 2 agents ---- */
  kubelet2: {
    group: "agent",
    icon: "⚙️",
    label: "Kubelet",
    kind: "Node agent",
    x: 578,
    y: 458,
    w: 150,
    h: 62,
    desc: "The Kubelet is the agent on each node. It talks to the API server, pulls images, starts containers, and constantly reports Pod health.",
  },
  kproxy2: {
    group: "agent",
    icon: "🧭",
    label: "kube-proxy",
    kind: "Node network",
    x: 852,
    y: 458,
    w: 150,
    h: 62,
    desc: "kube-proxy programs the node's network rules so traffic to a Service is forwarded to one of its Pods.",
  },
  pod2a: {
    group: "pod",
    icon: "📦",
    label: "Pod",
    kind: "Smallest unit",
    x: 570,
    y: 540,
    w: 140,
    h: 176,
    creatable: true,
    desc: "A Pod is the smallest deployable unit in Kubernetes — one or more containers that share the same network and storage.",
  },
  pod2b: {
    group: "pod",
    icon: "📦",
    label: "Pod",
    kind: "Smallest unit",
    x: 718,
    y: 540,
    w: 140,
    h: 176,
    creatable: true,
    desc: "A Pod is the smallest deployable unit in Kubernetes — one or more containers that share the same network and storage.",
  },
  cont2a: {
    group: "container",
    icon: "🚀",
    label: "app",
    kind: "Container",
    x: 586,
    y: 600,
    w: 108,
    h: 88,
    creatable: true,
    desc: "The container runs your actual application image in an isolated process with its own filesystem.",
  },
  cont2b: {
    group: "container",
    icon: "🚀",
    label: "app",
    kind: "Container",
    x: 734,
    y: 600,
    w: 108,
    h: 88,
    creatable: true,
    desc: "The container runs your actual application image in an isolated process with its own filesystem.",
  },
  pod2c: {
    group: "pod",
    icon: "📦",
    label: "Pod",
    kind: "Replica (HPA)",
    x: 866,
    y: 540,
    w: 140,
    h: 176,
    creatable: true,
    desc: "An extra Pod replica created by the Horizontal Pod Autoscaler (HPA) when load rises. Adding replicas spreads traffic across more Pods.",
  },
  cont2c: {
    group: "container",
    icon: "🚀",
    label: "app",
    kind: "Container",
    x: 882,
    y: 600,
    w: 108,
    h: 88,
    creatable: true,
    desc: "The container runs your actual application image in an isolated process with its own filesystem.",
  },

  /* ---- Storage ---- */
  config: {
    group: "config",
    icon: "🔐",
    label: "Config & Secrets",
    kind: "ConfigMap · Secret",
    x: 1064,
    y: 466,
    w: 178,
    h: 96,
    desc: "ConfigMaps hold non-secret settings (env vars, config files); Secrets hold sensitive data (passwords, tokens, TLS keys). Pods mount them as files or environment variables, so you can change configuration without rebuilding the image.",
  },
  pv: {
    group: "storage",
    icon: "💾",
    label: "Persistent Volume",
    kind: "Durable storage",
    x: 1064,
    y: 600,
    w: 178,
    h: 110,
    desc: "A Persistent Volume provides durable storage that outlives any Pod. Pods claim it with a PersistentVolumeClaim and mount it into their containers.",
  },
};

/* ---------------------------------------------------------------------
   POD METADATA — used by the live "Cluster actions" (chaos / self-heal,
   rolling update, autoscaling). Maps each Pod to its node, kubelet and
   container, and marks which Pods are base replicas vs. HPA scale replicas.
   --------------------------------------------------------------------- */
KV.podSet = {
  pod1a: { node: "node1", kubelet: "kubelet1", cont: "cont1a", base: true },
  pod1b: { node: "node1", kubelet: "kubelet1", cont: "cont1b", base: true },
  pod2a: { node: "node2", kubelet: "kubelet2", cont: "cont2a", base: true },
  pod2b: { node: "node2", kubelet: "kubelet2", cont: "cont2b", base: true },
  pod1c: { node: "node1", kubelet: "kubelet1", cont: "cont1c", scale: true },
  pod2c: { node: "node2", kubelet: "kubelet2", cont: "cont2c", scale: true },
};
KV.basePods = ["pod1a", "pod1b", "pod2a", "pod2b"];
KV.scalePods = ["pod1c", "pod2c"];

/* ---------------------------------------------------------------------
   LINKS — static topology lines (also light up when packets travel).
   type only affects styling; "dashed" links are conceptual (pull/apply).
   --------------------------------------------------------------------- */
KV.links = [
  // pipeline
  { from: "dev", to: "git" },
  { from: "git", to: "build" },
  { from: "build", to: "test" },
  { from: "test", to: "image" },
  { from: "image", to: "registry" },
  // kubectl apply
  { from: "dev", to: "apiserver", dashed: true },
  // control plane internal
  { from: "apiserver", to: "etcd" },
  { from: "apiserver", to: "scheduler" },
  { from: "apiserver", to: "controller" },
  // scheduling
  { from: "scheduler", to: "kubelet1", dashed: true },
  { from: "scheduler", to: "kubelet2", dashed: true },
  // image pull
  { from: "registry", to: "kubelet1", dashed: true },
  { from: "registry", to: "kubelet2", dashed: true },
  // service endpoints
  { from: "service", to: "pod1a" },
  { from: "service", to: "pod2a" },
  // ingress traffic
  { from: "user", to: "ingress" },
  { from: "ingress", to: "service" },
  // storage
  { from: "pv", to: "pod1b" },
  { from: "pv", to: "pod2b" },
];

/* ---------------------------------------------------------------------
   STEPS — the narrated, animated story.
   Each step has: phase, title, text, log + an ordered list of actions.
   Action types (read by animator.runActions):
     { highlight:[ids] }                 → focus these components
     { state:{id, value} }               → set comp state (working/done/pending/running)
     { reveal:[ids] }                    → "create" hidden pods/containers
     { badge:{id, text, cls} }           → small status text inside a pod
     { packet:{from,to,color,label} }    → one packet, awaited
     { packets:[ {from,to,...}, ... ] }  → many packets in parallel, awaited
     { wait: ms }                        → pause
   --------------------------------------------------------------------- */
KV.steps = [
  {
    phase: "CI",
    title: "Commit & push code",
    text: "A developer commits new code and pushes it to the Git repository. This is the spark that starts everything.",
    log: "Developer pushed code to Git",
    actions: [
      { highlight: ["dev", "git"] },
      { state: { id: "dev", value: "done" } },
      { packet: { from: "dev", to: "git", color: "code", label: "code" } },
      { state: { id: "git", value: "done" } },
    ],
  },
  {
    phase: "CI",
    title: "CI pipeline starts",
    text: "The push triggers the CI pipeline. The build stage compiles the app and pulls in all its dependencies.",
    log: "CI triggered → building application",
    actions: [
      { highlight: ["git", "build"] },
      { state: { id: "build", value: "working" } },
      { packet: { from: "git", to: "build", color: "code", label: "build" } },
      { wait: 350 },
      { state: { id: "build", value: "done" } },
    ],
  },
  {
    phase: "CI",
    title: "Run automated tests",
    text: "Tests run against the freshly built code. Only green tests are allowed to move forward.",
    log: "Tests passed ✅",
    actions: [
      { highlight: ["build", "test"] },
      { state: { id: "test", value: "working" } },
      { packet: { from: "build", to: "test", color: "code", label: "test" } },
      { wait: 300 },
      { state: { id: "test", value: "done" } },
    ],
  },
  {
    phase: "CI",
    title: "Build the container image",
    text: "The app is packaged into an immutable container image — your code plus everything it needs to run.",
    log: "Container image built 📦",
    actions: [
      { highlight: ["test", "image"] },
      { state: { id: "image", value: "working" } },
      {
        packet: { from: "test", to: "image", color: "code", label: "package" },
      },
      { wait: 300 },
      { state: { id: "image", value: "done" } },
    ],
  },
  {
    phase: "CI",
    title: "Push image to the registry",
    text: "The new image is pushed to the container registry, where the cluster can pull it later.",
    log: "Image pushed to registry 🗄️",
    actions: [
      { highlight: ["image", "registry"] },
      {
        packet: {
          from: "image",
          to: "registry",
          color: "image",
          label: "v1.0",
        },
      },
      { state: { id: "registry", value: "done" } },
    ],
  },

  {
    phase: "CD",
    title: "kubectl apply (deploy!)",
    text: "Now we deploy. The CD system sends a Deployment manifest to the cluster's API Server — “please run 4 copies of this image”.",
    log: "kubectl apply → API Server",
    actions: [
      { highlight: ["dev", "apiserver"] },
      {
        packet: {
          from: "dev",
          to: "apiserver",
          color: "manifest",
          label: "manifest.yaml",
        },
      },
      { state: { id: "apiserver", value: "done" } },
    ],
  },
  {
    phase: "CD",
    title: "Store desired state in etcd",
    text: "The API Server validates the request and records the desired state in etcd — the cluster's source of truth.",
    log: "Desired state saved in etcd",
    actions: [
      { highlight: ["apiserver", "etcd"] },
      {
        packet: {
          from: "apiserver",
          to: "etcd",
          color: "manifest",
          label: "save",
        },
      },
      { state: { id: "etcd", value: "done" } },
    ],
  },
  {
    phase: "CD",
    title: "Controller creates the Pods",
    text: "The Deployment controller notices the new desired state and creates a ReplicaSet, which requests 4 Pods. They start in a Pending state (no node yet).",
    log: "ReplicaSet created 4 Pending Pods",
    actions: [
      { highlight: ["controller", "apiserver"] },
      {
        packet: {
          from: "controller",
          to: "apiserver",
          color: "manifest",
          label: "ReplicaSet",
        },
      },
      { reveal: ["pod1a", "pod1b", "pod2a", "pod2b"] },
      { state: { id: "pod1a", value: "pending" } },
      { state: { id: "pod1b", value: "pending" } },
      { state: { id: "pod2a", value: "pending" } },
      { state: { id: "pod2b", value: "pending" } },
      { badge: { id: "pod1a", text: "Pending", cls: "pending" } },
      { badge: { id: "pod1b", text: "Pending", cls: "pending" } },
      { badge: { id: "pod2a", text: "Pending", cls: "pending" } },
      { badge: { id: "pod2b", text: "Pending", cls: "pending" } },
    ],
  },
  {
    phase: "CD",
    title: "Scheduler places Pods on Nodes",
    text: "The Scheduler finds the best Worker Node for each pending Pod based on available resources, and tells each node's Kubelet.",
    log: "Scheduler assigned Pods to Nodes",
    actions: [
      { highlight: ["scheduler", "kubelet1", "kubelet2"] },
      { revealLinks: [["apiserver", "scheduler"]] },
      {
        packets: [
          {
            from: "scheduler",
            to: "kubelet1",
            color: "manifest",
            label: "assign",
          },
          {
            from: "scheduler",
            to: "kubelet2",
            color: "manifest",
            label: "assign",
          },
        ],
      },
    ],
  },
  {
    phase: "RUN",
    title: "Kubelet pulls the image",
    text: "Each node's Kubelet pulls the exact container image from the registry — the same artifact your CI built earlier.",
    log: "Kubelets pulling image from registry",
    actions: [
      { highlight: ["registry", "kubelet1", "kubelet2"] },
      {
        packets: [
          { from: "registry", to: "kubelet1", color: "image", label: "image" },
          { from: "registry", to: "kubelet2", color: "image", label: "image" },
        ],
      },
    ],
  },
  {
    phase: "RUN",
    title: "Create the containers",
    text: "The container runtime unpacks the image and starts a container inside each Pod. Watch the containers come to life! 🚀",
    log: "Containers created inside Pods",
    actions: [
      { highlight: ["pod1a", "pod1b", "pod2a", "pod2b"] },
      { reveal: ["cont1a", "cont1b", "cont2a", "cont2b"] },
      { pulse: ["pod1a", "pod1b", "pod2a", "pod2b"] },
      { state: { id: "cont1a", value: "running" } },
      { state: { id: "cont1b", value: "running" } },
      { state: { id: "cont2a", value: "running" } },
      { state: { id: "cont2b", value: "running" } },
    ],
  },
  {
    phase: "RUN",
    title: "Pods are Running 🟢",
    text: "Health checks pass and the Pods flip from Pending to Running. Your app is now alive on the cluster.",
    log: "All Pods are Running 🟢",
    actions: [
      { state: { id: "pod1a", value: "running" } },
      { state: { id: "pod1b", value: "running" } },
      { state: { id: "pod2a", value: "running" } },
      { state: { id: "pod2b", value: "running" } },
      { badge: { id: "pod1a", text: "Running", cls: "running" } },
      { badge: { id: "pod1b", text: "Running", cls: "running" } },
      { badge: { id: "pod2a", text: "Running", cls: "running" } },
      { badge: { id: "pod2b", text: "Running", cls: "running" } },
      { pulse: ["pod1a", "pod1b", "pod2a", "pod2b"] },
    ],
  },
  {
    phase: "SERVE",
    title: "Service finds the Pods",
    text: "The Service automatically discovers the healthy Pods and will load-balance traffic evenly across all of them.",
    log: "Service endpoints registered",
    actions: [
      { highlight: ["service", "pod1a", "pod2a"] },
      { state: { id: "service", value: "done" } },
      {
        packets: [
          { from: "service", to: "pod1a", color: "traffic", label: "" },
          { from: "service", to: "pod2a", color: "traffic", label: "" },
        ],
      },
    ],
  },
  {
    phase: "SERVE",
    title: "Mount Persistent Storage",
    text: "Pods that need to keep data mount a Persistent Volume, so their data survives restarts and rescheduling.",
    log: "Persistent Volume mounted to Pods",
    actions: [
      { highlight: ["pv", "pod1b", "pod2b"] },
      { state: { id: "pv", value: "done" } },
      {
        packets: [
          { from: "pv", to: "pod1b", color: "storage", label: "mount" },
          { from: "pv", to: "pod2b", color: "storage", label: "mount" },
        ],
      },
    ],
  },
  {
    phase: "SERVE",
    title: "Ingress serves live traffic",
    text: "A user's request hits the Ingress, which routes it through the Service to a healthy Pod — and your app responds. 🎉",
    log: "User traffic served end-to-end 🎉",
    actions: [
      { highlight: ["user", "ingress", "service"] },
      { state: { id: "ingress", value: "done" } },
      {
        packet: {
          from: "user",
          to: "ingress",
          color: "traffic",
          label: "GET /",
        },
      },
      {
        packet: {
          from: "ingress",
          to: "service",
          color: "traffic",
          label: "route",
        },
      },
      {
        packet: {
          from: "service",
          to: "pod2a",
          color: "traffic",
          label: "→ Pod",
        },
      },
      { celebrate: true },
    ],
  },
];

/* Index of the last CI step. Steps 0..CI_END run during "Run CI";
   the rest run when you click "Deploy to Kubernetes". */
KV.CI_END = KV.steps.map((s) => s.phase).lastIndexOf("CI");

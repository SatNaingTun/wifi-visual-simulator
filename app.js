const canvas = document.getElementById("simCanvas");
const ctx = canvas.getContext("2d");
const simWrap = document.querySelector(".sim-wrap");

const clientCountInput = document.getElementById("clientCount");
const wifiTypeInput = document.getElementById("wifiType");
const radiusInput = document.getElementById("radius");
const speedInput = document.getElementById("speed");
const clientCountValue = document.getElementById("clientCountValue");
const wifiMeta = document.getElementById("wifiMeta");
const radiusValue = document.getElementById("radiusValue");
const speedValue = document.getElementById("speedValue");
const toggleBtn = document.getElementById("toggle");
const resetBtn = document.getElementById("reset");

const WIFI_PROFILES = {
  n: {
    label: "802.11n",
    note: "Longest range, lower throughput.",
    rangeFactor: 1.2,
    packetRate: 0.75,
    maxRateMbps: 150
  },
  ac: {
    label: "802.11ac",
    note: "Faster throughput, medium range.",
    rangeFactor: 0.95,
    packetRate: 1.05,
    maxRateMbps: 866
  },
  ax: {
    label: "802.11ax",
    note: "Balanced range and high throughput.",
    rangeFactor: 1.05,
    packetRate: 1.25,
    maxRateMbps: 1200
  }
};

const router = { x: 0, y: 0, radius: 0, baseRadius: Number(radiusInput.value) };
let wifiType = wifiTypeInput.value;
let clients = [];
let packets = [];
let running = true;
let speedScale = Number(speedInput.value) / 10;
let waveTick = 0;

function fitCanvas() {
  const rect = simWrap.getBoundingClientRect();
  canvas.width = Math.floor(rect.width * window.devicePixelRatio);
  canvas.height = Math.floor(rect.height * window.devicePixelRatio);
  ctx.setTransform(window.devicePixelRatio, 0, 0, window.devicePixelRatio, 0, 0);
  router.x = rect.width * 0.52;
  router.y = rect.height * 0.52;
}

function randomClient() {
  const rect = simWrap.getBoundingClientRect();
  return {
    x: Math.random() * rect.width,
    y: Math.random() * rect.height,
    vx: (Math.random() * 2 - 1) * 1.2,
    vy: (Math.random() * 2 - 1) * 1.2,
    status: "offline",
    rssi: -100
  };
}

function seedClients(count) {
  clients = Array.from({ length: count }, randomClient);
  packets = [];
}

function currentProfile() {
  return WIFI_PROFILES[wifiType] || WIFI_PROFILES.ax;
}

function syncWifiTypeUI() {
  const profile = currentProfile();
  wifiMeta.textContent = `${profile.note} Peak PHY ${profile.maxRateMbps} Mbps.`;
}

function updateRouterRadius() {
  router.radius = Math.round(router.baseRadius * currentProfile().rangeFactor);
}

function distance(a, b) {
  const dx = a.x - b.x;
  const dy = a.y - b.y;
  return Math.sqrt(dx * dx + dy * dy);
}

function rssiFromDistance(d) {
  const normalized = Math.max(1, d);
  const rssi = -30 - 25 * Math.log10(normalized);
  return Math.max(-95, Math.min(-30, rssi));
}

function updateClient(client, width, height) {
  client.x += client.vx * speedScale;
  client.y += client.vy * speedScale;

  if (client.x < 0 || client.x > width) client.vx *= -1;
  if (client.y < 0 || client.y > height) client.vy *= -1;

  client.x = Math.max(0, Math.min(width, client.x));
  client.y = Math.max(0, Math.min(height, client.y));

  const d = distance(client, router);
  client.rssi = rssiFromDistance(d);

  if (d <= router.radius * 0.75) client.status = "connected";
  else if (d <= router.radius) client.status = "weak";
  else client.status = "offline";

  if (client.status !== "offline" && Math.random() < 0.035 * speedScale * currentProfile().packetRate) {
    packets.push({
      from: { x: client.x, y: client.y },
      to: { x: router.x, y: router.y },
      t: 0
    });
  }
}

function updatePackets() {
  packets = packets
    .map((p) => ({ ...p, t: p.t + 0.03 * speedScale }))
    .filter((p) => p.t <= 1);
}

function drawRouter() {
  for (let i = 0; i < 3; i += 1) {
    const pulse = ((waveTick + i * 30) % 100) / 100;
    const radius = router.radius * pulse;
    ctx.beginPath();
    ctx.arc(router.x, router.y, radius, 0, Math.PI * 2);
    ctx.strokeStyle = `rgba(15, 163, 177, ${0.35 - pulse * 0.3})`;
    ctx.lineWidth = 2;
    ctx.stroke();
  }

  ctx.beginPath();
  ctx.arc(router.x, router.y, 14, 0, Math.PI * 2);
  ctx.fillStyle = "#0fa3b1";
  ctx.fill();
  ctx.fillStyle = "#ffffff";
  ctx.font = "700 10px Space Grotesk";
  ctx.textAlign = "center";
  ctx.fillText("AP", router.x, router.y + 3);
}

function drawClients() {
  for (const client of clients) {
    if (client.status !== "offline") {
      ctx.beginPath();
      ctx.moveTo(router.x, router.y);
      ctx.lineTo(client.x, client.y);
      ctx.strokeStyle = client.status === "connected" ? "rgba(46, 196, 182, 0.35)" : "rgba(255, 209, 102, 0.35)";
      ctx.lineWidth = 1;
      ctx.stroke();
    }

    ctx.beginPath();
    ctx.arc(client.x, client.y, 6, 0, Math.PI * 2);
    ctx.fillStyle = client.status === "connected" ? "#2ec4b6" : client.status === "weak" ? "#ffd166" : "#ff6b6b";
    ctx.fill();
  }
}

function drawPackets() {
  for (const packet of packets) {
    const x = packet.from.x + (packet.to.x - packet.from.x) * packet.t;
    const y = packet.from.y + (packet.to.y - packet.from.y) * packet.t;
    ctx.beginPath();
    ctx.arc(x, y, 3, 0, Math.PI * 2);
    ctx.fillStyle = "#102027";
    ctx.fill();
  }
}

function drawStats(width) {
  const profile = currentProfile();
  const connected = clients.filter((c) => c.status === "connected").length;
  const weak = clients.filter((c) => c.status === "weak").length;
  const offline = clients.length - connected - weak;
  const avgRssi = clients.length
    ? (clients.reduce((sum, c) => sum + c.rssi, 0) / clients.length).toFixed(1)
    : "-";

  ctx.fillStyle = "rgba(255, 255, 255, 0.78)";
  ctx.fillRect(14, 14, 295, 98);
  ctx.strokeStyle = "rgba(16, 32, 39, 0.15)";
  ctx.strokeRect(14, 14, 295, 98);
  ctx.fillStyle = "#102027";
  ctx.font = "600 12px Space Grotesk";
  ctx.textAlign = "left";
  ctx.fillText(`Connected: ${connected}   Weak: ${weak}   Offline: ${offline}`, 24, 40);
  ctx.fillText(`Average RSSI: ${avgRssi} dBm`, 24, 62);
  ctx.fillText(`Type: ${profile.label}   Peak: ${profile.maxRateMbps} Mbps`, 24, 82);
  ctx.fillText(`Coverage: ${router.radius}px`, 24, 102);

  ctx.textAlign = "right";
  ctx.fillText(`${profile.label} AP`, width - 16, 24);
}

function draw() {
  const rect = simWrap.getBoundingClientRect();
  const width = rect.width;
  const height = rect.height;

  ctx.clearRect(0, 0, width, height);

  const grad = ctx.createLinearGradient(0, 0, width, height);
  grad.addColorStop(0, "#f7fffb");
  grad.addColorStop(1, "#eef2ff");
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, width, height);

  drawRouter();
  drawClients();
  drawPackets();
  drawStats(width);
}

function tick() {
  const rect = simWrap.getBoundingClientRect();
  if (running) {
    for (const client of clients) updateClient(client, rect.width, rect.height);
    updatePackets();
    waveTick += 1 + speedScale * 0.6;
  }
  draw();
  requestAnimationFrame(tick);
}

clientCountInput.addEventListener("input", () => {
  const count = Number(clientCountInput.value);
  clientCountValue.textContent = String(count);
  seedClients(count);
});

radiusInput.addEventListener("input", () => {
  router.baseRadius = Number(radiusInput.value);
  radiusValue.textContent = String(router.baseRadius);
  updateRouterRadius();
});

speedInput.addEventListener("input", () => {
  speedScale = Number(speedInput.value) / 10;
  speedValue.textContent = speedScale.toFixed(1);
});

wifiTypeInput.addEventListener("change", () => {
  wifiType = wifiTypeInput.value;
  syncWifiTypeUI();
  updateRouterRadius();
});

toggleBtn.addEventListener("click", () => {
  running = !running;
  toggleBtn.textContent = running ? "Pause" : "Resume";
});

resetBtn.addEventListener("click", () => {
  seedClients(Number(clientCountInput.value));
  packets = [];
});

window.addEventListener("resize", fitCanvas);

fitCanvas();
syncWifiTypeUI();
updateRouterRadius();
seedClients(Number(clientCountInput.value));
tick();

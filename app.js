import { createClient } from "https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2/+esm";
import { SUPABASE_KEY, SUPABASE_URL } from "./config.js";

const $ = (id) => document.getElementById(id);
const state = { assets: [], tickets: [], current: null };
const STATUSES = ["open", "in_progress", "fixed", "closed"];
const NEXT = {
  open: [["in_progress", "Start"], ["fixed", "Mark fixed"]],
  in_progress: [["fixed", "Mark fixed"]],
  fixed: [["closed", "Close"], ["open", "Reopen"]],
  closed: [],
};
const LABEL = { open: "Open", in_progress: "In progress", fixed: "Fixed", closed: "Closed" };

function banner(text) {
  $("banner").textContent = text || "";
  $("banner").hidden = !text;
}

// Builds elements with textContent only: anyone can file a ticket, so never inject HTML.
function el(tag, attrs = {}, ...children) {
  const node = document.createElement(tag);
  for (const [key, value] of Object.entries(attrs)) {
    if (key === "class") node.className = value;
    else if (key.startsWith("on")) node.addEventListener(key.slice(2), value);
    else node.setAttribute(key, value);
  }
  for (const child of children) if (child != null) node.append(child);
  return node;
}

const db = SUPABASE_URL && SUPABASE_KEY ? createClient(SUPABASE_URL, SUPABASE_KEY) : null;

// ---------------------------------------------------------------------------
// Tabs
// ---------------------------------------------------------------------------
document.querySelectorAll("button.tab").forEach((tab) => {
  tab.addEventListener("click", () => {
    document.querySelectorAll("button.tab").forEach((t) => t.classList.toggle("active", t === tab));
    document.querySelectorAll(".view").forEach((v) => v.classList.toggle("active", v.id === tab.dataset.tab));
  });
});

// ---------------------------------------------------------------------------
// Tickets
// ---------------------------------------------------------------------------
function ago(iso) {
  const minutes = Math.round((Date.now() - new Date(iso).getTime()) / 60000);
  if (minutes < 1) return "just now";
  if (minutes < 60) return `${minutes} min ago`;
  return `${Math.round(minutes / 60)} h ago`;
}

async function setStatus(ticket, status) {
  const { error } = await db
    .from("tickets")
    .update({ status, updated_at: new Date().toISOString() })
    .eq("id", ticket.id);
  if (error) banner(error.message);
}

function ticketCard(ticket) {
  const asset = state.assets.find((a) => a.id === ticket.asset_id);
  const photo =
    ticket.photo_url && ticket.photo_url.startsWith(SUPABASE_URL)
      ? el("img", { src: ticket.photo_url, alt: `Photo for ticket ${ticket.id}`, loading: "lazy" })
      : null;
  return el(
    "div",
    { class: "card", "data-id": String(ticket.id) },
    el("div", { class: "top" },
      el("b", {}, `#${ticket.id} ${ticket.title}`),
      el("span", { class: `pill ${ticket.severity}` }, ticket.severity),
    ),
    el("div", { class: "meta" },
      `${LABEL[ticket.status]} · ${ticket.kind}${asset ? ` · ${asset.id}` : ""} · ${ago(ticket.created_at)}`,
    ),
    photo,
    el("div", { class: "actions" },
      ...NEXT[ticket.status].map(([to, label]) => el("button", { onclick: () => setStatus(ticket, to) }, label)),
    ),
  );
}

// ---------------------------------------------------------------------------
// Glasses: the job you're looking at, and its tickets rolling up
// ---------------------------------------------------------------------------
function renderAssets() {
  $("assets").replaceChildren(
    ...state.assets.map((a) =>
      el("button", { class: `chip${state.current === a.id ? " active" : ""}`, onclick: () => look(a.id) }, a.id)
    ),
  );
}

function look(assetId) {
  if (state.current === assetId) return;
  state.current = assetId;
  renderAssets();
  renderCards(true);
}

function renderCards(animate = false) {
  const asset = state.assets.find((a) => a.id === state.current);
  $("looking").textContent = asset
    ? `Looking at ${asset.id} · ${asset.name} · Zone ${asset.zone}`
    : "Pick the job you’re looking at, or point the camera at its QR tag";
  const open = asset ? state.tickets.filter((t) => t.asset_id === asset.id && t.status !== "closed") : [];
  const cards = $("cards");
  cards.replaceChildren(
    ...(asset && !open.length
      ? [el("div", { class: "card muted" }, `No open tickets on ${asset.id}`)]
      : open.sort((a, b) => b.id - a.id).map(ticketCard)),
  );
  if (animate) {
    cards.classList.remove("rollup");
    void cards.offsetWidth;
    cards.classList.add("rollup");
  }
}

// ---------------------------------------------------------------------------
// Board
// ---------------------------------------------------------------------------
function renderBoard() {
  for (const status of STATUSES) {
    const list = state.tickets.filter((t) => t.status === status).sort((a, b) => b.id - a.id);
    $(`col-${status}`).replaceChildren(
      ...(list.length ? list.map(ticketCard) : [el("div", { class: "card muted" }, "Nothing here")]),
    );
  }
}

function render(changedId) {
  renderCards();
  renderBoard();
  if (changedId != null) {
    document.querySelectorAll(`[data-id="${changedId}"]`).forEach((card) => card.classList.add("flash"));
  }
}

// ---------------------------------------------------------------------------
// Data and Realtime
// ---------------------------------------------------------------------------
async function load() {
  const [assets, tickets] = await Promise.all([
    db.from("assets").select("*").order("id"),
    db.from("tickets").select("*").order("id"),
  ]);
  const error = assets.error || tickets.error;
  if (error) {
    banner(`Supabase: ${error.message}`);
    return;
  }
  state.assets = assets.data;
  state.tickets = tickets.data;
  renderAssets();
  render();
  // Start on a job that has open tickets, so the lens shows something right away.
  const busy = state.assets.find((a) => state.tickets.some((t) => t.asset_id === a.id && t.status !== "closed"));
  if (busy || state.assets[0]) look((busy || state.assets[0]).id);
}

function subscribe() {
  db.channel("tickets-live")
    .on("postgres_changes", { event: "*", schema: "public", table: "tickets" }, (change) => {
      if (change.eventType === "DELETE") {
        state.tickets = state.tickets.filter((t) => t.id !== change.old.id);
        render();
        return;
      }
      const index = state.tickets.findIndex((t) => t.id === change.new.id);
      if (index === -1) state.tickets.push(change.new);
      else state.tickets[index] = change.new;
      render(change.new.id);
    })
    .subscribe((status) => {
      const live = status === "SUBSCRIBED";
      $("live").textContent = live ? "● live" : "○ offline";
      $("live").className = `live ${live ? "on" : "off"}`;
    });
}

// ---------------------------------------------------------------------------
// Camera, QR tags and defect reports
// ---------------------------------------------------------------------------
let detector = null;

async function startCamera() {
  try {
    const stream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: "environment" }, audio: false });
    $("camera").srcObject = stream;
    $("nocam").hidden = true;
    if ("BarcodeDetector" in window) {
      detector = new window.BarcodeDetector({ formats: ["qr_code"] });
      scanTags();
    }
  } catch {
    $("nocam").hidden = false;
    $("nocam").textContent = "No camera here. Reports still work, without a photo.";
  }
}

// Point the camera at a job's QR tag and its tickets roll up.
async function scanTags() {
  const video = $("camera");
  if (detector && video.readyState >= 2) {
    try {
      const codes = await detector.detect(video);
      const hit = codes.map((c) => c.rawValue.trim().toUpperCase()).find((v) => state.assets.some((a) => a.id === v));
      if (hit) look(hit);
    } catch {
      // ignore a frame that couldn't be read
    }
  }
  setTimeout(scanTags, 600);
}

async function grabFrame() {
  const video = $("camera");
  if (!video.srcObject || !video.videoWidth) return null;
  const canvas = $("grab");
  const scale = Math.min(1, 1280 / video.videoWidth);
  canvas.width = Math.round(video.videoWidth * scale);
  canvas.height = Math.round(video.videoHeight * scale);
  canvas.getContext("2d").drawImage(video, 0, 0, canvas.width, canvas.height);
  return await new Promise((resolve) => canvas.toBlob(resolve, "image/jpeg", 0.8));
}

async function report() {
  if (!state.current) {
    banner("Pick the job you’re looking at first.");
    return;
  }
  const button = $("report");
  button.disabled = true;
  button.textContent = "Reporting…";
  try {
    let photoUrl = null;
    const frame = await grabFrame();
    if (frame) {
      const path = `${state.current}/${Date.now()}.jpg`;
      const upload = await db.storage.from("photos").upload(path, frame, { contentType: "image/jpeg" });
      if (upload.error) throw upload.error;
      photoUrl = db.storage.from("photos").getPublicUrl(path).data.publicUrl;
    }
    const { error } = await db.from("tickets").insert({
      asset_id: state.current,
      title: $("title").value.trim() || `Defect at ${state.current}`,
      kind: "defect",
      severity: $("severity").value,
      photo_url: photoUrl,
    });
    if (error) throw error;
    $("title").value = "";
    banner("");
  } catch (error) {
    banner(`Could not report: ${error.message}`);
  } finally {
    button.disabled = false;
    button.textContent = "Report defect + photo";
  }
}

$("startCam").addEventListener("click", startCamera);
$("report").addEventListener("click", report);

if (!db) {
  banner("Add your Supabase project URL and publishable key to config.js.");
} else {
  load().then(subscribe);
}

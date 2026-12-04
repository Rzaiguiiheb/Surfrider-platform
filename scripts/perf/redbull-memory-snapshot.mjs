#!/usr/bin/env node
/**
 * Capture Chrome DevTools memory metrics for the Ocean Pulse tab.
 * Requires Node 24+ and Chromium launched with --remote-debugging-port.
 * No third-party package is required.
 */
import { mkdir, writeFile } from "node:fs/promises";
import { resolve } from "node:path";

const cdpEndpoint = process.env.CDP_ENDPOINT ?? "http://127.0.0.1:9222";
const appUrl = process.env.APP_URL ?? "http://127.0.0.1:4173";
const outputDirectory = process.env.MEMORY_OUTPUT_DIR ?? "artifacts/memory";
const memoryLimitMiB = Number(process.env.MEMORY_LIMIT_MB ?? 300);

if (typeof WebSocket === "undefined") {
  throw new Error("This script requires Node 24+ with the built-in WebSocket API.");
}

async function getJson(url) {
  const response = await fetch(url, { cache: "no-store" });
  if (!response.ok) throw new Error("HTTP " + response.status + " while reading " + url);
  return response.json();
}

async function connectWebSocket(url) {
  const socket = new WebSocket(url);
  await new Promise((resolveOpen, rejectOpen) => {
    socket.addEventListener("open", resolveOpen, { once: true });
    socket.addEventListener("error", () => rejectOpen(new Error("Could not connect to Chrome DevTools.")), { once: true });
  });

  let nextId = 0;
  const pending = new Map();

  socket.addEventListener("message", (event) => {
    let message;
    try {
      message = JSON.parse(String(event.data));
    } catch {
      return;
    }
    if (!message.id || !pending.has(message.id)) return;

    const entry = pending.get(message.id);
    pending.delete(message.id);
    clearTimeout(entry.timeout);
    if (message.error) entry.reject(new Error(message.error.message ?? "Chrome DevTools command failed."));
    else entry.resolve(message.result ?? {});
  });

  socket.addEventListener("close", () => {
    for (const entry of pending.values()) {
      clearTimeout(entry.timeout);
      entry.reject(new Error("Chrome DevTools connection closed."));
    }
    pending.clear();
  });

  return {
    send(method, params = {}) {
      const id = ++nextId;
      return new Promise((resolveCommand, rejectCommand) => {
        const timeout = setTimeout(() => {
          pending.delete(id);
          rejectCommand(new Error("Timed out waiting for " + method));
        }, 10_000);
        pending.set(id, { resolve: resolveCommand, reject: rejectCommand, timeout });
        socket.send(JSON.stringify({ id, method, params }));
      });
    },
    close() {
      socket.close();
    },
  };
}

function toMiB(bytes) {
  return Number.isFinite(bytes) && bytes >= 0
    ? Number((bytes / (1024 * 1024)).toFixed(2))
    : null;
}

const version = await getJson(cdpEndpoint + "/json/version");
const targets = await getJson(cdpEndpoint + "/json/list");
const pageTarget = targets.find((target) =>
  target.type === "page" &&
  typeof target.url === "string" &&
  target.url.startsWith(appUrl)
);

if (!pageTarget?.webSocketDebuggerUrl) {
  throw new Error("No Chrome page found for " + appUrl + ". Open the app in the remote-debugging browser first.");
}

const [browser, page] = await Promise.all([
  connectWebSocket(version.webSocketDebuggerUrl),
  connectWebSocket(pageTarget.webSocketDebuggerUrl),
]);

try {
  await page.send("Performance.enable");
  const [metricResponse, processResponse] = await Promise.all([
    page.send("Performance.getMetrics"),
    browser.send("SystemInfo.getProcessInfo"),
  ]);

  const metrics = Object.fromEntries(
    (metricResponse.metrics ?? []).map((metric) => [metric.name, metric.value])
  );
  const processes = (processResponse.processInfo ?? []).map((process) => ({
    type: process.type,
    id: process.id,
    privateMemoryMiB: toMiB(Number(process.privateMemory)),
  }));

  const knownProcesses = processes.filter((process) => process.privateMemoryMiB !== null);
  const totalPrivateMemoryMiB = knownProcesses.length
    ? Number(knownProcesses.reduce((sum, process) => sum + process.privateMemoryMiB, 0).toFixed(2))
    : null;
  const rendererPrivateMemoryMiB = knownProcesses
    .filter((process) => process.type === "renderer")
    .reduce((sum, process) => sum + process.privateMemoryMiB, 0);
  const jsHeapUsedMiB = toMiB(Number(metrics.JSHeapUsedSize));
  const jsHeapTotalMiB = toMiB(Number(metrics.JSHeapTotalSize));

  const snapshot = {
    capturedAt: new Date().toISOString(),
    appUrl: pageTarget.url,
    pageTitle: pageTarget.title ?? null,
    browserVersion: version.Browser ?? null,
    memoryLimitMiB,
    totalChromePrivateMemoryMiB: totalPrivateMemoryMiB,
    rendererPrivateMemoryMiB: Number(rendererPrivateMemoryMiB.toFixed(2)),
    jsHeapUsedMiB,
    jsHeapTotalMiB,
    domNodes: metrics.Nodes ?? null,
    documents: metrics.Documents ?? null,
    frames: metrics.Frames ?? null,
    eventListeners: metrics.JSEventListeners ?? null,
    processBreakdown: processes,
    within300MiBBudget: totalPrivateMemoryMiB === null
      ? null
      : totalPrivateMemoryMiB < memoryLimitMiB,
    notes: [
      "Private memory is aggregated across Chrome processes in this browser profile.",
      "JS heap is a tab-level metric and is not equivalent to total browser memory.",
      "Use a clean profile with one Ocean Pulse tab; record Chrome Task Manager memory footprint as supporting evidence.",
    ],
  };

  await mkdir(outputDirectory, { recursive: true });
  const fileName = "snapshot-" + snapshot.capturedAt.replaceAll(":", "-") + ".json";
  const outputPath = resolve(outputDirectory, fileName);
  await writeFile(outputPath, JSON.stringify(snapshot, null, 2) + "\n", "utf8");
  process.stdout.write(JSON.stringify({ outputPath, snapshot }, null, 2) + "\n");

  if (process.env.ENFORCE_MEMORY_LIMIT === "1" &&
      totalPrivateMemoryMiB !== null &&
      totalPrivateMemoryMiB >= memoryLimitMiB) {
    process.exitCode = 1;
  }
} finally {
  page.close();
  browser.close();
}

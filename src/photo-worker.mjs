// Reads photos in a second thread, so the server keeps answering (Render restarts an app that stops answering).
import { Worker, isMainThread, parentPort } from "node:worker_threads";
import { opencv, Retake } from "./straighten.mjs";
import { ReadError } from "./document-reader.mjs";

let worker = null, last = 0;
const waiting = new Map();
function stopped() {
  worker = null;
  for (const { reject } of waiting.values()) reject(new ReadError("service_error"));
  waiting.clear();
}
function start() {
  worker = new Worker(new URL(import.meta.url));
  worker.on("message", ({ id, page, retake, error }) => {
    const w = waiting.get(id);
    waiting.delete(id);
    if (!waiting.size) worker?.unref();
    if (page) w?.resolve(page); else w?.reject(retake ? new Retake(retake) : new ReadError(error));
  });
  worker.on("error", stopped);
  worker.on("exit", stopped);
  worker.unref(); // after the listeners, which would otherwise keep the process alive
}
export function readPhotoAside(photo) {
  if (!worker) start();
  worker.ref();
  return new Promise((resolve, reject) => { waiting.set(++last, { resolve, reject }); worker.postMessage({ id: last, photo }); });
}

/** Loads the image library early, while she is still talking. It takes several seconds on a slow server. */
export function warmUp() {
  if (!worker) start();
  worker.postMessage({ warm: true });
}

if (!isMainThread && parentPort) {
  parentPort.on("message", async ({ id, photo, warm }) => {
    if (warm) { await opencv().catch(() => {}); return; }
    try {
      const { readPhoto } = await import("./read-photo.mjs");
      parentPort.postMessage({ id, page: await readPhoto(Buffer.from(photo)) });
    } catch (e) { parentPort.postMessage(e instanceof Retake ? { id, retake: e.reason } : { id, error: e instanceof ReadError ? e.code : "service_error" }); }
  });
}

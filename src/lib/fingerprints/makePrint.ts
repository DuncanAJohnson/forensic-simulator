import type { Print, PrintSettings } from "./types.ts";
import PrintWorker from "./worker.ts?worker";

/**
 * Asks the background worker for a print. Only call this in the browser.
 * Requests are answered in the order they were made.
 */
let worker: Worker | null = null;
let nextId = 0;
const waiting = new Map<number, { resolve: (print: Print) => void; reject: (error: Error) => void }>();

export function makePrint(settings: PrintSettings, seed: number): Promise<Print> {
  if (!worker) {
    worker = new PrintWorker();
    worker.onmessage = (event: MessageEvent<{ id: number; print: Print }>) => {
      waiting.get(event.data.id)?.resolve(event.data.print);
      waiting.delete(event.data.id);
    };
    // If the worker fails, give up on everything it was doing and start a
    // fresh one next time.
    worker.onerror = (event) => {
      event.preventDefault();
      for (const { reject } of waiting.values()) reject(new Error(event.message || "The print could not be drawn."));
      waiting.clear();
      worker?.terminate();
      worker = null;
    };
  }
  const id = nextId++;
  return new Promise((resolve, reject) => {
    waiting.set(id, { resolve, reject });
    worker!.postMessage({ id, settings, seed });
  });
}

/// <reference lib="webworker" />
import { generatePrint } from "./print.ts";
import type { PrintSettings } from "./types.ts";

/**
 * Draws prints in the background, so the page stays responsive during the
 * second or so each one takes.
 */
self.onmessage = (event: MessageEvent<{ id: number; settings: PrintSettings; seed: number }>) => {
  const { id, settings, seed } = event.data;
  const print = generatePrint(settings, seed);
  self.postMessage({ id, print }, [print.ridges.buffer, print.outline.buffer, print.ink.buffer, print.clarity.buffer]);
};

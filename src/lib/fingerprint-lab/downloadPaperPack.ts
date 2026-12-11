import { DOWNLOAD_SCALE, drawPrint } from "#lib/fingerprints/image.ts";
import { makePrint } from "#lib/fingerprints/makePrint.ts";
import { wholePrint } from "#lib/fingerprints/render.ts";
import { makeZip, type ZipFile } from "#lib/zip.ts";
import { printsOf, type Activity } from "./activity.ts";
import { answerSheet, paperImages } from "./paperPack.ts";

/** A file name made from an activity's title, e.g. "crime-scene-lineup". */
export const fileStem = (title: string) =>
  title
    .toLowerCase()
    .normalize("NFKD")
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-|-$/g, "") || "fingerprint-lab";

/**
 * Downloads a paper version of an activity as one zip: every print as a
 * Classic image with its answer key image, and answers.txt. Calls
 * `onprogress` as the images are made, since a lineup takes a little while.
 */
export async function downloadPaperPack(activity: Activity, onprogress?: (done: number, total: number) => void) {
  const prints = await Promise.all(
    activity.questions.map((question) => Promise.all(printsOf(question).map((ref) => makePrint(ref.settings, ref.seed)))),
  );
  const images = paperImages(activity, prints);
  const files: ZipFile[] = [{ name: "answers.txt", data: new TextEncoder().encode(answerSheet(activity, prints)) }];
  const canvas = document.createElement("canvas");
  for (const [done, image] of images.entries()) {
    onprogress?.(done, images.length);
    const print = prints[image.question][image.print];
    drawPrint(canvas, print, {
      region: wholePrint(print),
      scale: DOWNLOAD_SCALE.classic,
      answers: image.answers,
      circled: image.circled,
      nameCircled: image.nameCircled,
    });
    const blob = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, "image/png"));
    if (!blob) throw new Error("The browser could not make the images.");
    files.push({ name: image.name, data: new Uint8Array(await blob.arrayBuffer()) });
  }
  onprogress?.(images.length, images.length);

  const zip = new Blob([makeZip(files)], { type: "application/zip" });
  const link = document.createElement("a");
  link.href = URL.createObjectURL(zip);
  link.download = `${fileStem(activity.title)}-paper-version.zip`;
  link.click();
  setTimeout(() => URL.revokeObjectURL(link.href), 10_000);
}

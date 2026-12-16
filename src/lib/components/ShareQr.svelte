<script lang="ts">
  // A student link as a QR code to project, print or post: a button that
  // opens it large, with a PNG download and a one-page print.
  import { tick } from "svelte";
  import QRCode from "qrcode";
  import { downloadBlob } from "#lib/download.ts";
  import { fileStem } from "#lib/fingerprint-lab/downloadPaperPack.ts";

  let {
    title,
    link,
    labelled = false,
  }: {
    /** The activity's title. */
    title: string;
    /** The full student link. */
    link: string;
    /** Show the words beside the icon, where there's room. */
    labelled?: boolean;
  } = $props();

  let svg = $state("");
  let dialog = $state<HTMLDialogElement>();
  let showing = $state(false);
  /** This activity's sheet is the one being printed. */
  let printing = $state(false);
  const uid = $props.id();

  // The QR code is only made while someone can see it, not for every activity
  // listed on the page.
  $effect(() => {
    svg = "";
    const drawing = link;
    if (!drawing || !(showing || printing)) return;
    QRCode.toString(drawing, { type: "svg", margin: 1, errorCorrectionLevel: "M" }).then((made) => {
      if (drawing === link) svg = made;
    });
  });

  function show() {
    showing = true;
    dialog?.showModal();
  }

  async function printSheet() {
    printing = true;
    dialog?.close();
    document.documentElement.dataset.printing = "";
    addEventListener(
      "afterprint",
      () => {
        printing = false;
        delete document.documentElement.dataset.printing;
      },
      { once: true },
    );
    await tick();
    print();
  }

  async function downloadPng() {
    const url = await QRCode.toDataURL(link, { margin: 2, width: 1024, errorCorrectionLevel: "M" });
    downloadBlob(`${fileStem(title)}-qr-code.png`, await (await fetch(url)).blob());
  }
</script>

<button
  type="button"
  class={labelled ? "btn" : "btn btn-icon"}
  aria-haspopup="dialog"
  aria-label={labelled ? undefined : "QR code"}
  title={labelled ? undefined : "QR code"}
  disabled={!link}
  onclick={show}
>
  <svg viewBox="0 0 24 24" class="icon" aria-hidden="true">
    <path d="M3 8V3h5M16 3h5v5M21 16v5h-5M8 21H3v-5" fill="none" stroke="currentColor" stroke-width="2" />
    <g fill="currentColor">
      <rect x="7" y="7" width="4" height="4" />
      <rect x="13" y="7" width="4" height="4" />
      <rect x="7" y="13" width="4" height="4" />
      <rect x="13" y="13" width="2" height="2" />
      <rect x="15" y="15" width="2" height="2" />
    </g>
  </svg>
  {#if labelled}QR code{/if}
</button>

<dialog
  bind:this={dialog}
  aria-labelledby="qr-title-{uid}"
  onclose={() => (showing = false)}
  onmousedown={(event) => {
    if (event.target === dialog) {
      event.preventDefault();
      dialog?.close();
    }
  }}
>
  <div class="dialog-body">
    <div class="dialog-head">
      <h2 id="qr-title-{uid}">QR code <small>{title}</small></h2>
      <button type="button" class="close" aria-label="Close" onclick={() => dialog?.close()}>×</button>
    </div>
    <p class="hint">Students scan it to open the activity on a tablet or Chromebook.</p>
    <div class="code" role="img" aria-label="QR code for the student link">
      <!-- Made in this browser by the QR library, from the link. -->
      {@html svg}
    </div>
    <div class="dialog-actions">
      <button type="button" class="btn" onclick={downloadPng}>Download PNG</button>
      <button type="button" class="btn btn-primary" onclick={printSheet}>Print</button>
    </div>
  </div>
</dialog>

<div class="qr-sheet" data-active={printing || undefined}>
  <h1>{title}</h1>
  <div class="sheet-code">
    {@html svg}
  </div>
  <p>Scan to open the activity{link ? ` · ${new URL(link).host}` : ""}</p>
</div>

<style>
  .icon {
    width: 20px;
    height: 20px;
  }

  dialog {
    width: min(26rem, calc(100% - 2rem));
    margin: auto;
    padding: 0;
    color: var(--ink);
    border: 1px solid var(--ink);
    background: #fff;
    box-shadow: 6px 6px 0 var(--ink);
  }

  dialog::backdrop {
    background: #0d151199;
  }

  .dialog-body {
    display: grid;
    gap: 14px;
    padding: 20px;
  }

  .dialog-head {
    display: flex;
    align-items: flex-start;
    justify-content: space-between;
    gap: 8px;
  }

  h2 {
    margin: 0;
    font: 700 24px var(--display);
  }

  h2 small {
    display: block;
    color: #5d6b60;
    font: 400 15px var(--serif);
  }

  .hint {
    margin: 0;
    color: #5d6b60;
    font-size: 14px;
  }

  .close {
    width: 40px;
    height: 40px;
    border: 0;
    background: none;
    font-size: 26px;
    cursor: pointer;
  }

  .close:hover {
    background: #f4f8dc;
  }

  .code {
    min-height: 200px;
    border: 1px solid #c9cec5;
  }

  .code :global(svg),
  .sheet-code :global(svg) {
    display: block;
    width: 100%;
    height: auto;
  }

  .dialog-actions {
    display: grid;
    grid-template-columns: 1fr 1fr;
    gap: 10px;
  }

  .qr-sheet {
    display: none;
    color: #000;
    text-align: center;
  }

  .qr-sheet h1 {
    font: 800 40px var(--display);
  }

  .sheet-code {
    width: 14cm;
    margin: 1cm auto;
  }

  @media print {
    :global(html[data-printing] body *) {
      visibility: hidden;
    }

    .qr-sheet[data-active] {
      display: block;
      position: absolute;
      inset: 0 0 auto;
    }

    :global(html[data-printing] .qr-sheet[data-active]),
    :global(html[data-printing] .qr-sheet[data-active] *) {
      visibility: visible;
    }
  }
</style>

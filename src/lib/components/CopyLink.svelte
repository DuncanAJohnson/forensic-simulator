<script lang="ts">
  // Copies a student link. If the browser refuses the clipboard, the link is
  // shown for the teacher to copy by hand.
  let {
    link,
    labelled = false,
    onbeforecopy,
  }: {
    /** The full student link. */
    link: string;
    /** Show the words beside the icon, where there's room. */
    labelled?: boolean;
    onbeforecopy?: () => void;
  } = $props();

  let copied = $state(false);
  /** The clipboard was refused, so the link is shown to copy by hand. */
  let failed = $state(false);
  let root: HTMLElement;
  let button: HTMLButtonElement;
  const uid = $props.id();

  async function copy() {
    if (!link) return;
    onbeforecopy?.();
    try {
      await navigator.clipboard.writeText(link);
      copied = true;
      failed = false;
      setTimeout(() => (copied = false), 2000);
    } catch {
      failed = true;
    }
  }

  function close(refocus = true) {
    failed = false;
    if (refocus) button.focus();
  }
</script>

<svelte:window
  onpointerdown={(e) => failed && !root.contains(e.target as Node) && close(false)}
  onkeydown={(e) => {
    if (failed && e.key === "Escape") {
      e.preventDefault();
      close();
    }
  }}
/>

<div class="copy" bind:this={root}>
  <button
    bind:this={button}
    type="button"
    class={labelled ? "btn" : "btn btn-icon"}
    class:copied
    aria-label={labelled ? undefined : copied ? "Copied!" : "Copy student link"}
    title={labelled ? undefined : copied ? "Copied!" : "Copy student link"}
    disabled={!link}
    onclick={copy}
  >
    <svg viewBox="0 0 24 24" aria-hidden="true">
      {#if copied}
        <path d="M5 12.5l4.5 4.5L19 7.5" />
      {:else}
        <path d="M10 13a5 5 0 0 0 7.5.5l3-3a5 5 0 0 0-7-7l-1.7 1.7" />
        <path d="M14 11a5 5 0 0 0-7.5-.5l-3 3a5 5 0 0 0 7 7l1.7-1.7" />
      {/if}
    </svg>
    {#if labelled}{copied ? "Copied!" : "Copy link"}{/if}
  </button>
  <span class="sr-only" role="status">{copied ? "Link copied" : ""}</span>
  {#if failed}
    <div class="popover">
      <div class="popover-head">
        <label for={uid}>This browser wouldn't copy it. Copy this link:</label>
        <button type="button" class="close" aria-label="Close" onclick={() => close()}>×</button>
      </div>
      <!-- svelte-ignore a11y_autofocus -->
      <input id={uid} readonly autofocus value={link} onfocus={(e) => e.currentTarget.select()} />
    </div>
  {/if}
</div>

<style>
  .copy {
    position: relative;
  }

  svg {
    width: 20px;
    height: 20px;
    fill: none;
    stroke: currentColor;
    stroke-width: 2;
    stroke-linecap: round;
    stroke-linejoin: round;
  }

  .copied {
    background: #d9efc9;
  }

  .popover {
    position: absolute;
    top: 100%;
    right: 0;
    z-index: 20;
    width: min(20rem, calc(100vw - 2rem));
    margin-top: 6px;
    padding: 12px;
    border: 1px solid var(--ink);
    background: #fff;
    box-shadow: 4px 4px 0 var(--ink);
    font-size: 14px;
  }

  .popover-head {
    display: flex;
    align-items: flex-start;
    justify-content: space-between;
    gap: 8px;
  }

  .close {
    width: 32px;
    height: 32px;
    margin: -6px -6px 0 0;
    border: 0;
    background: none;
    font-size: 22px;
    cursor: pointer;
  }

  .popover input {
    width: 100%;
    margin-top: 6px;
    padding: 8px;
    border: 1px solid #9aa29b;
    font: 400 12px var(--mono);
  }
</style>

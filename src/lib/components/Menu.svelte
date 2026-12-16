<script lang="ts" module>
  export type MenuItem = {
    label: string;
    onselect?: () => void;
    href?: string;
    newTab?: boolean;
    danger?: boolean;
  };
</script>

<script lang="ts">
  // A small dropdown of actions. Closes on Escape, on a click outside, when
  // focus leaves it, and after a choice. The arrow keys, Home and End move
  // between items.
  import { tick, type Snippet } from "svelte";

  let {
    label,
    items,
    trigger,
    triggerClass = "btn",
  }: {
    /** Accessible name for the button. */
    label: string;
    items: MenuItem[];
    trigger: Snippet;
    triggerClass?: string;
  } = $props();

  let open = $state(false);
  let root: HTMLElement;
  let button: HTMLButtonElement;
  let list = $state<HTMLElement>();
  /** The list opens rightward when opening leftward would go off screen. */
  let leftAligned = $state(false);

  const menuItems = () => Array.from(list?.querySelectorAll<HTMLElement>('[role="menuitem"]') ?? []);

  async function openAt(which: "first" | "last") {
    leftAligned = false;
    open = true;
    await tick();
    if (list && list.getBoundingClientRect().left < 0) leftAligned = true;
    const all = menuItems();
    (which === "first" ? all[0] : all.at(-1))?.focus();
  }

  function onbuttonkey(e: KeyboardEvent) {
    if (e.key === "ArrowDown" || e.key === "ArrowUp") {
      e.preventDefault();
      openAt(e.key === "ArrowDown" ? "first" : "last");
    }
  }

  function onmenukey(e: KeyboardEvent) {
    const all = menuItems();
    const at = all.indexOf(document.activeElement as HTMLElement);
    const go = (i: number) => all[(i + all.length) % all.length]?.focus();
    if (e.key === "ArrowDown") go(at + 1);
    else if (e.key === "ArrowUp") go(at - 1);
    else if (e.key === "Home") go(0);
    else if (e.key === "End") go(all.length - 1);
    else return;
    e.preventDefault();
  }

  function close(refocus = true) {
    open = false;
    if (refocus) button.focus();
  }

  function onfocusout(e: FocusEvent) {
    const next = e.relatedTarget as Node | null;
    if (open && next && !root.contains(next)) close(false);
  }

  function choose(item: MenuItem) {
    close(false);
    item.onselect?.();
  }
</script>

<svelte:window
  onpointerdown={(e) => open && !root.contains(e.target as Node) && close(false)}
  onkeydown={(e) => {
    if (open && e.key === "Escape") {
      e.preventDefault();
      close();
    }
  }}
/>

<div class="menu" bind:this={root} {onfocusout}>
  <button
    bind:this={button}
    type="button"
    aria-label={label}
    aria-haspopup="menu"
    aria-expanded={open}
    class={triggerClass}
    onclick={() => (open ? close(false) : openAt("first"))}
    onkeydown={onbuttonkey}
  >
    {@render trigger()}
  </button>
  {#if open}
    <div bind:this={list} role="menu" tabindex="-1" aria-label={label} onkeydown={onmenukey} class="list" class:left={leftAligned}>
      {#each items as item (item.label)}
        {#if item.href}
          <a
            role="menuitem"
            tabindex="-1"
            href={item.href}
            target={item.newTab ? "_blank" : undefined}
            rel={item.newTab ? "noopener" : undefined}
            onclick={() => close(false)}
          >
            {item.label}
          </a>
        {:else}
          <button type="button" role="menuitem" tabindex="-1" class:danger={item.danger} onclick={() => choose(item)}>
            {item.label}
          </button>
        {/if}
      {/each}
    </div>
  {/if}
</div>

<style>
  .menu {
    position: relative;
  }

  .list {
    position: absolute;
    right: 0;
    z-index: 30;
    min-width: 210px;
    margin-top: 6px;
    border: 1px solid var(--ink);
    background: #fff;
    box-shadow: 4px 4px 0 var(--ink);
  }

  .list.left {
    right: auto;
    left: 0;
  }

  .list a,
  .list button {
    display: block;
    width: 100%;
    min-height: 44px;
    padding: 11px 16px;
    color: var(--ink);
    border: 0;
    border-bottom: 1px solid #e1e4dd;
    background: none;
    font: 600 16px var(--display);
    letter-spacing: 0.02em;
    text-align: left;
    text-decoration: none;
    white-space: nowrap;
    cursor: pointer;
  }

  .list > :last-child {
    border-bottom: 0;
  }

  .list a:hover,
  .list a:focus-visible,
  .list button:hover,
  .list button:focus-visible {
    outline: none;
    background: #f4f8dc;
    box-shadow: inset 3px 0 0 var(--acid);
  }

  .list .danger {
    color: #a3221b;
  }
</style>

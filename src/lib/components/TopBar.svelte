<script lang="ts">
  import Logo from "./Logo.svelte";

  interface Props {
    /** The name beside the logo, e.g. "EVIDENCE ROOM". */
    title?: string;
    /** The small line under the name, if any. */
    subtitle?: string;
    /**
     * What the brand does when clicked. A string is a link to that address; a
     * function is run instead, for a simulation that resets itself in place.
     */
    home?: string | (() => void);
    /** Describes where the brand leads, for screen readers. */
    homeLabel?: string;
    /** The case number stamped on the right, when a scene is open. */
    caseNumber?: string;
    /** A link shown on the right instead of the case stamp. */
    back?: { href: string; label: string };
  }

  let {
    title = "FORENSIC SIMULATOR",
    subtitle,
    home = "/",
    homeLabel = "Forensic Simulator home",
    caseNumber,
    back,
  }: Props = $props();
</script>

<header class="topbar">
  {#if typeof home === "string"}
    <a class="brand" href={home} aria-label={homeLabel}>
      <span class="brand-mark"><Logo size={52} /></span>
      <span>
        <strong>{title}</strong>
        {#if subtitle}<small>{subtitle}</small>{/if}
      </span>
    </a>
  {:else}
    <button class="brand" onclick={home} aria-label={homeLabel}>
      <span class="brand-mark"><Logo size={52} /></span>
      <span>
        <strong>{title}</strong>
        {#if subtitle}<small>{subtitle}</small>{/if}
      </span>
    </button>
  {/if}

  {#if back}
    <a href={back.href} class="back-link">{back.label}</a>
  {:else if caseNumber}
    <div class="case-stamp">
      <span>ACTIVE CASE</span>
      <strong>{caseNumber}</strong>
    </div>
  {/if}
</header>

<style>
  .topbar {
    position: relative;
    z-index: 20;
    height: 76px;
    padding: 0 4vw;
    display: flex;
    align-items: center;
    justify-content: space-between;
    background: #0d1511;
    border-bottom: 1px solid #ffffff1f;
  }

  .brand {
    display: flex;
    align-items: center;
    gap: 13px;
    border: 0;
    color: var(--paper);
    background: none;
    text-align: left;
    text-decoration: none;
    cursor: pointer;
  }

  .brand-mark {
    display: block;
    color: var(--acid);
  }

  .brand strong,
  .brand small {
    display: block;
    font-family: var(--mono);
    letter-spacing: 0.1em;
  }

  .brand strong {
    font-size: 13px;
  }

  .brand small {
    margin-top: 3px;
    color: #9da89f;
    font-size: 8px;
  }

  .case-stamp {
    display: flex;
    flex-direction: column;
    padding-left: 24px;
    border-left: 1px solid #ffffff24;
    font-family: var(--mono);
  }

  .case-stamp span {
    color: #94a097;
    font-size: 8px;
    letter-spacing: 0.16em;
  }

  .case-stamp strong {
    color: var(--acid);
    font-size: 16px;
    letter-spacing: 0.08em;
  }

  .back-link {
    color: #9da89f;
    font: 600 10px var(--mono);
    letter-spacing: 0.12em;
    text-decoration: none;
    transition: color 0.2s ease;
  }

  .back-link:hover {
    color: var(--acid);
  }

  @media (max-width: 600px) {
    .topbar {
      height: 64px;
      padding: 0 15px;
    }

    .case-stamp {
      padding-left: 12px;
    }

    .case-stamp span {
      display: none;
    }

    .brand strong {
      font-size: 11px;
    }

    .brand-mark :global(svg) {
      width: 44px;
      height: 44px;
    }
  }
</style>

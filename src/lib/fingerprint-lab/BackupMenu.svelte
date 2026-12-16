<script lang="ts">
  // Download the teacher's activities as one file, and add them back from one.
  import Menu from "#lib/components/Menu.svelte";
  import { downloadText } from "#lib/download.ts";
  import { backupFileName, makeBackup, mergeBackup, readBackup } from "./savedActivities.ts";

  let { onrestored }: { onrestored: () => void } = $props();

  let picker: HTMLInputElement;
  let dialog: HTMLDialogElement;
  let message = $state<{ ok: boolean; text: string } | null>(null);

  function download() {
    downloadText(backupFileName(), makeBackup(localStorage), "application/json");
  }

  const plural = (n: number) => `${n} ${n === 1 ? "activity" : "activities"}`;

  async function chosen() {
    const file = picker.files?.[0];
    picker.value = "";
    if (!file) return;
    const backup = readBackup(await file.text());
    if (!backup.ok) message = { ok: false, text: backup.error };
    else if (!backup.activities.length) message = { ok: false, text: "This backup has no activities in it." };
    else {
      try {
        const { added, updated, unchanged } = mergeBackup(localStorage, backup.activities);
        const parts = [
          added && `Added ${plural(added)}.`,
          updated && `Updated ${plural(updated)} with newer versions.`,
          unchanged && `${plural(unchanged)} ${unchanged === 1 ? "was" : "were"} already here.`,
        ].filter(Boolean);
        message = { ok: true, text: parts.join(" ") };
        onrestored();
      } catch {
        message = { ok: false, text: "This browser wouldn't save the activities. Nothing was changed." };
      }
    }
    dialog.showModal();
  }
</script>

<Menu
  label="Backup"
  items={[
    { label: "Download a backup", onselect: download },
    { label: "Restore from a backup…", onselect: () => picker.click() },
  ]}
>
  {#snippet trigger()}Backup ▾{/snippet}
</Menu>
<input bind:this={picker} type="file" accept=".json,application/json" hidden onchange={chosen} />

<dialog bind:this={dialog} aria-labelledby="restore-title" onclose={() => (message = null)}>
  {#if message}
    <h2 id="restore-title">{message.ok ? "Backup restored" : "Couldn't restore that file"}</h2>
    <p>{message.text}</p>
    <div class="ok"><button type="button" class="btn btn-primary" onclick={() => dialog.close()}>OK</button></div>
  {/if}
</dialog>

<style>
  dialog {
    width: min(28rem, calc(100% - 2rem));
    margin: auto;
    padding: 22px;
    color: var(--ink);
    border: 1px solid var(--ink);
    background: #fff;
    box-shadow: 6px 6px 0 var(--ink);
  }

  dialog::backdrop {
    background: #0d151199;
  }

  h2 {
    margin: 0 0 8px;
    font: 700 24px var(--display);
  }

  .ok {
    display: flex;
    justify-content: flex-end;
    margin-top: 14px;
  }
</style>

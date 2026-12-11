// See https://svelte.dev/docs/kit/types#app.d.ts
declare global {
  namespace App {}

  /** The Cloudflare Web Analytics token, or "" outside production. Set in vite.config.ts. */
  const __CF_BEACON_TOKEN__: string;
}

export {};

// The virtual modules src/assets-module.ts serves.
declare module 'virtual:vitepress-mermaid-kit' {
  import type { ClientConfig } from '@merfolk-js/mermaid-kit/client';
  export const clientConfig: ClientConfig;
}
declare module 'virtual:vitepress-mermaid-kit/styles.css' {}

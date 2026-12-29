/// <reference types="vite/client" />
import { start } from '@merfolk-js/mermaid-kit/client';
import '@merfolk-js/mermaid-kit/styles.css';
import { kit } from './kit.js';

const runtime = start(kit.clientConfig);

document.querySelector('#toggle')?.addEventListener('click', () => {
  document.documentElement.classList.toggle('dark');
});

// Client-side navigation at its smallest: the other page's content, without a reload.
document.querySelector('#swap')?.addEventListener('click', async () => {
  const response = await fetch('/sequence-diagram/');
  const next = new DOMParser().parseFromString(await response.text(), 'text/html');
  const main = next.querySelector('main');
  if (!main) throw new Error('The page has no <main>.');
  document.querySelector('main')?.replaceWith(main);
  await runtime.refresh();
});

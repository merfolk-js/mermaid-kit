// Shared by the demo pages. Mermaid loads each diagram type from its own file the first time it
// draws one. If that request fails, Mermaid draws its "Syntax error in text" graphic, which blames
// the diagram's source, and the browser remembers the failed import until the page is reloaded.
// So in place of that graphic, say what happened and offer the reload.

// What Chromium, Firefox and WebKit each call a failed `import()`.
const LOAD_FAILURE = /dynamically imported module|Importing a module script failed/i;

function hint() {
  const message = document.createElement('p');
  message.className = 'load-error';
  message.setAttribute('role', 'alert');
  const reload = document.createElement('button');
  reload.type = 'button';
  reload.textContent = 'Reload the page';
  reload.addEventListener('click', () => location.reload());
  message.append("Couldn't load part of Mermaid. ", reload);
  return message;
}

/** `mermaid.run(options)`, with a reload hint in place of the error graphic of a failed load. */
export async function runMermaid(mermaid, options) {
  try {
    await mermaid.run(options);
  } catch (error) {
    // Anything else is a real error in a diagram, which Mermaid's own graphic describes.
    if (!LOAD_FAILURE.test(error?.message ?? '')) throw error;
    const nodes = options.nodes ?? document.querySelectorAll(options.querySelector);
    for (const node of nodes) {
      const graphic = node.querySelector('svg[aria-roledescription="error"]');
      if (!graphic) continue;
      // Mermaid 11 and 12 leave the graphic inside the element they drew it in.
      let drawn = graphic;
      while (drawn.parentElement !== node) drawn = drawn.parentElement;
      drawn.replaceWith(hint());
    }
  }
}

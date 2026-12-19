import App from './App.svelte';

const a = new App({ target: document.body });
a.$set({ b: 1 });
export const b = new App({ target: document.body });
new App({ target: document.body, hydrate: true });
const options = {};
new App({ target: document.body, ...options });
foo(new App({ target: document.body }));

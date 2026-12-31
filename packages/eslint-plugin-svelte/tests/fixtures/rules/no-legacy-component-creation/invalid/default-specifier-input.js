import { default as App, defaults } from './App.svelte';
import { 'default' as Other, Named } from './Other.svelte';

new App({ target: document.body, props: defaults });
new Other({ target: document.body });
new Named({ target: document.body });

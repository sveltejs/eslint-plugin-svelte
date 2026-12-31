import { mount } from 'svelte';
import App from './App.svelte';
import Other from './other.js';
import { Named } from './App.svelte';

mount(App, { target: document.body });
new Other({ target: document.body });
new Named({ target: document.body });
new App();
new App({ props: {} });

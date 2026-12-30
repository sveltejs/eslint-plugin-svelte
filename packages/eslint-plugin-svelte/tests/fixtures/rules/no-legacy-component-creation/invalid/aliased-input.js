import { mount as m } from 'svelte';
import App from './App.svelte';

new App({ target: document.body });
m(App, { target: document.body });

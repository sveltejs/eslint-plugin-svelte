import { mount } from 'svelte';
import App from './App.svelte';

new App(({ target: document.body }));
new App(/* options */ { target: document.body });
new App(
	// options
	{ target: document.body }
);
new (App)({ target: document.body }, );
new /* class */ App({ target: document.body });

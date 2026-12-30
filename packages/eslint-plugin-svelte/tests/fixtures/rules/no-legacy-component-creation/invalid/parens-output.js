import { mount } from 'svelte';
import App from './App.svelte';

mount(App, ({ target: document.body }));
mount(App, /* options */ { target: document.body });
mount(App,
	// options
	{ target: document.body }
);
mount(App, { target: document.body }, );
new /* class */ App({ target: document.body });

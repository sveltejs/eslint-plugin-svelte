import { mount as m, mount } from 'svelte';
import App from './App.svelte';

for (const m of document.querySelectorAll('.app')) {
	mount(App, { target: m });
}

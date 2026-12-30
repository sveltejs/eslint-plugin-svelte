import { mount as m } from 'svelte';
import App from './App.svelte';

for (const m of document.querySelectorAll('.app')) {
	new App({ target: m });
}

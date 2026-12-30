import { mount } from 'svelte';
import App from './App.svelte';

function render(mount) {
	new App({ target: mount });
}

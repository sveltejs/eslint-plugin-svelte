<script>
	import { setContext, getContext, onMount as mount, onDestroy } from 'svelte';
	import * as svelte from 'svelte';
	import { on } from 'svelte/events';

	const x = mount(() => {
		setContext('a', 1); // error
	});

	const init = () => mount(() => setContext('b', 2)); // error
	init();

	onDestroy(() => {
		getContext('c'); // error
	});

	svelte.onMount(() => {
		svelte.getContext('d'); // error
	});

	mount(async () => {
		getContext('e'); // error
	});

	on(document, 'click', () => {
		getContext('f'); // error
	});
	window.addEventListener('click', () => {
		getContext('g'); // error
	});
	window.setTimeout(() => {
		getContext('h'); // error
	});
	requestAnimationFrame(() => getContext('i')); // error
	queueMicrotask(function () {
		getContext('j'); // error
	});
</script>

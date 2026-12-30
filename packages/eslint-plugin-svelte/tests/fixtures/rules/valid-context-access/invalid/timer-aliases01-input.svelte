<script>
	import { getContext } from 'svelte';

	addEventListener('click', () => getContext('a')); // error
	globalThis.addEventListener('click', () => getContext('b')); // error

	const later = setTimeout;
	later(() => getContext('c'), 0); // error
	const { setTimeout: later2, queueMicrotask } = window;
	later2(() => getContext('d')); // error
	queueMicrotask(() => getContext('e')); // error
	const w = window;
	w.setTimeout(() => getContext('f')); // error
	const later3 = later;
	later3(() => getContext('g')); // error
	const later4 = setTimeout.bind(window);
	later4(() => getContext('h')); // error
	const listen = window.addEventListener;
	listen('click', () => getContext('i')); // error
</script>

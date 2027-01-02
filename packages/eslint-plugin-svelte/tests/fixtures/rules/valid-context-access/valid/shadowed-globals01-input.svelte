<script>
	import { getContext } from 'svelte';
	import { setTimeout, on } from './scheduler.js';

	setTimeout(() => getContext('a'));
	on(document, 'click', () => getContext('a'));

	const addEventListener = (type, listener) => listener();
	addEventListener('click', () => getContext('a'));

	let later = setTimeout;
	later = (fn) => fn();
	later(() => getContext('a'));
	const { setTimeout: later2 } = { setTimeout: (fn) => fn() };
	later2(() => getContext('a'));

	function other(getContext) {
		setInterval(() => getContext('a'));
	}
</script>

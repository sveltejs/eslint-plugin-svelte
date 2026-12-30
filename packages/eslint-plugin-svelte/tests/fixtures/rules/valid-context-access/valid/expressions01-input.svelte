<script>
	import { getContext, hasContext, setContext, onMount } from 'svelte';
	import { writable } from 'svelte/store';

	const store = writable();
	let x;
	x = getContext('key');
	$store = getContext('key');
	hasContext('key') || setContext('key', 1);
	x ? setContext('a', 1) : setContext('b', 2);
	onMount(getContext('cb'));
	setTimeout(() => {}, getContext('delay'));
	[1, 2].forEach((n) => setContext(n, n));
	new Promise((resolve) => resolve(getContext('a')));
	const object = {
		value: getContext('a'),
		get() {
			return getContext('a');
		}
	};

	class Model {
		static shared = getContext('a');
		value = getContext('a');
		constructor() {
			this.other = getContext('b');
		}
	}
</script>

<script>
	import { getContext, onMount, untrack } from 'svelte';

	onMount(() => {
		untrack(() => getContext('a')); // error
		[1].forEach((item) => getContext(item)); // error
		[1].map(byName);
		new Promise((resolve) => resolve(getContext('b'))); // error
	});
	function byName(name) {
		return getContext(name); // error
	}
	const target = new EventTarget();
	target.addEventListener('open', () => getContext('c')); // error
	window.setTimeout(() => getContext('d')); // error
	document.fonts?.ready.then(() => getContext('e')); // error

	setTimeout(() => {
		Array.from(['f'], (name) => getContext(name)); // error
		window.Array.from({ length: 1 }, byIndex);
	});
	const byIndex = (_, index) => getContext(index); // error
</script>

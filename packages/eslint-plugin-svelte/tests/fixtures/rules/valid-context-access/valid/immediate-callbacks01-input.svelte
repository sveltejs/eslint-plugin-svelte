<script>
	import { getContext } from 'svelte';
	import { List } from './list.js';

	const values = Array.from(['a'], (name) => getContext(name));
	const byName = (name) => getContext(name);
	[1].map(byName);
	setTimeout(() => {
		// Only the second argument is called.
		Array.from(() => getContext('b'));
		List.from([1], () => getContext('c'));
		console.log(values);
	});
	const load = (Array) => {
		setTimeout(() => Array.from([1], () => getContext('d')));
	};
	load(List);
</script>

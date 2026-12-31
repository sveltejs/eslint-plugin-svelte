<script>
	import { getContext, onMount } from 'svelte';

	const setup = () => () => getContext('a');
	setup();
	setTimeout(setup);
	// The promise of an async callback is ignored.
	const load = async () => () => getContext('b');
	onMount(load);
	const outer = () => () => () => getContext('c');
	onMount(outer);
	let changed = () => () => getContext('d');
	changed = () => {};
	onMount(changed);
</script>

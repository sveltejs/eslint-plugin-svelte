<script>
	import { getContext, setContext } from 'svelte';

	let { value } = $props();
	$effect(() => {
		setContext('a', value); // error
		return () => getContext('b'); // error
	});
	$effect.pre(() => {
		return () => getContext('c'); // error
	});
	const write = () => setContext('d', value); // error
	$effect(write);
</script>

<script>
	import { getContext, onMount } from 'svelte';

	onMount(() => () => getContext('a')); // error
	onMount(() => {
		return function () {
			getContext('b'); // error
		};
	});
	const cleanup = () => getContext('c'); // error
	onMount(() => (Math.random() > 0.5 ? cleanup : undefined));
</script>

<script>
	import { getContext, setContext } from 'svelte';

	setContext('a', 1);
	const data = await getContext('b');
	// Svelte restores the component after a top-level `await`.
	const value = getContext('c');
</script>

<p>{data} {value}</p>

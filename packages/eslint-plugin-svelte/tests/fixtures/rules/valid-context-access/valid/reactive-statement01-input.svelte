<script>
	import { getContext, setContext } from 'svelte';

	export let key;

	// The component is known when a reactive statement runs again.
	$: value = getContext(key);
	$: init = () => setContext('a', 1);
</script>

<p>{value}</p>

<script>
	import { getContext } from 'svelte';

	const defaults = { onclick: () => getContext('a') }; // error
	const other = { onfocus: () => {} };
</script>

<button onclick={() => {}} {...defaults} {...other} {...$$restProps} title="a">Open</button>

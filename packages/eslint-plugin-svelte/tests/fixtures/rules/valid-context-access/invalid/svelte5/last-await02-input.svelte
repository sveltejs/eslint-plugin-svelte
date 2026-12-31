<script lang="ts">
	import { getContext } from 'svelte';
	const key = Promise.resolve('user');
	// The types do not change the order.
	const typed = $derived(getContext((await key) as string)); // error
	const asserted = $derived(getContext((await key)!)); // error
</script>

{typed}
{asserted}

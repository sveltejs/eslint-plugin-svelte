<script>
	import { getContext } from 'svelte';

	const key = Promise.resolve('user');
	const read = (name) => getContext(name);
	const left = $derived((await key) ?? getContext('user'));
	const several = $derived((await key) ?? getContext(await key));
	// It fails, but this depends on how Svelte compiles the expression.
	const last = $derived(getContext(await key));
	const helper = $derived(read(await key));
</script>

{left}
{several}
{last}
{helper}
{(await key) ?? getContext(await key)}
{#if getContext(await key)}
	{@const value = getContext(await key)}
	{value}
{/if}

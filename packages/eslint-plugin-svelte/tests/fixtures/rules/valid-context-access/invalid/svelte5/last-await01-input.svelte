<script>
	import { getContext } from 'svelte';

	const key = Promise.resolve('user');
	const read = (name) => getContext(name); // error

	// Svelte does not restore the component after the last operand.
	const direct = $derived(getContext(await key)); // error
	const helper = $derived(read(await key));
	const template = $derived(getContext(`user-${await key}`)); // error
	const conditional = $derived(getContext(direct ? await key : 'user')); // error
	const array = $derived(getContext([1, await key])); // error

	async function load() {
		const value = $derived(getContext(await key)); // error
		return () => value;
	}
	load();
</script>

{direct}
{helper}
{template}
{conditional}
{array}
{getContext(await key)}
{#if getContext(await key)}a{/if}
{#key getContext(await key)}a{/key}
<p title={getContext(await key)} class:a={getContext(await key)}>Text</p>

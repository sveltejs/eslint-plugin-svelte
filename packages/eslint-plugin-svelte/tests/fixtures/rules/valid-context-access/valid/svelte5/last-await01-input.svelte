<script>
	import { getContext } from 'svelte';

	const key = Promise.resolve('user');
	const read = (name) => getContext(name);

	const left = $derived((await key) ?? getContext('user'));
	const helper = $derived((await key) || read('user'));
	const first = $derived(getContext(await key, 1));
	const member = $derived(getContext((await key).name));
	const operator = $derived(getContext(!(await key)));
	const spread = $derived(getContext(...(await key)));
	const nested = $derived(getContext((await key) ?? 'user'));
	const separate = $derived([getContext('user'), await key]);
</script>

{left}
{helper}
{first}
{member}
{operator}
{spread}
{nested}
{separate}
{(await key) ?? getContext('user')}
{#if left}
	{@const value = getContext(await key)}
	{value}
{/if}

<script>
	import { resolve } from '$app/paths';

	let { active } = $props();
	const off = false;
	const home = resolve('/');
	const links = $derived([{ href: active ? resolve('/test') : undefined }, { href: null }]);
</script>

<a href={resolve('/test')} {...off && { href: '/test' }}>Never set</a>
<a href="/test" {...!off && {}} rel="external">Empty</a>
<a href={resolve('/test')} {...null}>Null</a>
{#each links as { href = home } (href)}
	<a {href}>Resolved default</a>
{/each}

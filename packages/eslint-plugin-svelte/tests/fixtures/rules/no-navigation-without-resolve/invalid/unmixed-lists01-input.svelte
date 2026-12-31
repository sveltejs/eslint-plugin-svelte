<script>
	import { resolve } from '$app/paths';

	let { active } = $props();
	const links = [{ href: '/home' }, { href: '/about' }];
</script>

{#each links as link (link.href)}
	{#if link.href === active}<a href={link.href}>Condition</a>{/if}
{/each}
<a href={active ? '/raw' : resolve('/home')}>One branch</a>
<a href={resolve('/home')} {...active && { href: '/raw' }}>One object</a>

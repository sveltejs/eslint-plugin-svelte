<script lang="ts">
	import type { ResolvedPathname } from '$app/types';

	const links: readonly { href: ResolvedPathname }[] = [{ href: '/test' }] as const;
	const source = { href: '/test' } as const;
	const item: { href: ResolvedPathname } = source;
	const { href } = item;
	const alias = item;
	const list = [item];
</script>

{#each links as link (link.href)}
	<a href={link.href}>Constant list</a>
{/each}
<a href={item.href}>Constant object</a>
<a {href}>Destructured</a>
<a href={alias.href}>Alias</a>
<a href={list[0].href}>In a list</a>
<a {...item}>Spread</a>

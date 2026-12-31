<script lang="ts">
	import type { ResolvedPathname } from '$app/types';

	const paths: ResolvedPathname[] = ['/test'];
	const nav: { home: ResolvedPathname } = { home: '/test' };
	const pages: Record<string, ResolvedPathname> = { home: '/test' };
	let links: { href: ResolvedPathname }[] = $state([{ href: '/test' }]);
	const more = $state<{ href: ResolvedPathname }[]>([{ href: '/test' }]);
</script>

<a href={paths[0]}>Array</a>
<a href={nav.home}>Dot</a>
<a href={nav['home']}>Bracket</a>
<a href={pages.home}>Record</a>
{#each links as { href } (href)}
	<a {href}>Annotated state</a>
{/each}
{#each more as link (link.href)}
	<a href={link.href}>Type argument</a>
{/each}

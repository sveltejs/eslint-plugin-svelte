<script lang="ts">
	import type { ResolvedPathname } from '$app/types';

	const nav: { link: { href: ResolvedPathname } } = { link: { href: '/test' } };
	const {
		link: { href }
	} = nav;
	const pairs: [string, ResolvedPathname][] = [['Test', '/test']];
</script>

<a {...nav.link}>Spread of a property</a>
<a {href}>Destructured</a>
{#each pairs as [label, path] (label)}
	<a href={path}>{label}</a>
{/each}

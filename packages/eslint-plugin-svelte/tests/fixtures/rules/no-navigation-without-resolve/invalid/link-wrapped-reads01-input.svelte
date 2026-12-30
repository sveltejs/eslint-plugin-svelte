<script lang="ts">
	import { track } from './track.js';

	const link = { href: '/home' as string };
	const nested = { links: [{ href: '/home' }] };
	const casted = nested.links as { href: string }[];
	link.href!.trim();
	track(link.href!);
	track(link?.href as string);
	(nested.links.includes as (value: unknown) => boolean)(link.href);
</script>

<a href={link.href}>Home</a>
{#each casted as item (item.href)}
	<a href={item.href}>Home</a>
{/each}

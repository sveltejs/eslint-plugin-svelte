<script lang="ts">
	import { resolve } from '$app/paths';
	import { track } from './track.js';

	const link = { href: resolve('/home') as string };
	const nested = { links: [{ href: resolve('/home') }] };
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

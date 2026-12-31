<script lang="ts">
	import { goto } from '$app/navigation';

	let { extra } = $props();
	const mixed = [{ href: '/docs' }, { href: 'https://svelte.dev' }];
	const spread = [{ href: '/home' }, ...extra];
	const link = { href: '/home', state: { tab: 1 } };
	let links = $state([{ href: '/home', children: [{ href: '/more' }] }]);
	const first = $derived(links[0]);
	const Route = { Home: '/home', Search: '/search' } as const;
	type Route = (typeof Route)[keyof typeof Route];
	function visit() {
		goto(link.href);
	}
</script>

{#each mixed as item (item.href)}
	<a href={item.href}>External and internal</a>
{/each}
<a href={spread[0].href}>Before a spread</a>
<a href={link.href} onclick={visit}>Next to an object</a>
<a href={first.href}>Derived</a>
{#each links as item (item.href)}
	<a href={item.href}>Menu</a>
	{#if item.children && item.children.length}<span>More</span>{/if}
{/each}
<a href={Route.Home}>Type with the same name</a>

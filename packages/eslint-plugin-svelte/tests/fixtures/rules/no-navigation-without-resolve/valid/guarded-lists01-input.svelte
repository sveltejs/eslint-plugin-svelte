<script>
	import { goto } from '$app/navigation';
	import { asset, resolve } from '$app/paths';

	const links = [{ href: '/docs' }, { href: 'https://svelte.dev', target: '_blank' }];
	const files = [{ href: '/docs' }, { href: asset('/manual.pdf'), download: true }];
	const groups = [
		{ external: true, links: [{ href: 'https://svelte.dev' }] },
		{ links: [{ href: resolve('/docs') }] },
		{ hidden: true, links: [{ href: '/docs' }] }
	];
</script>

{#each links as link (link.href)}
	{#if link.target}
		<a {...link}>Spread</a>
	{:else}
		<a href={resolve(link.href)}>Internal</a>
	{/if}
	<a {...link.target ? link : {}}>Condition in a spread</a>
	{#if link.target}
		{@const external = link}
		<a href={external.href}>Alias in a condition</a>
	{/if}
	<button
		onclick={() => {
			if (!link.target) goto(resolve(link.href));
			else goto(link.href);
		}}>Go</button
	>
{/each}
{#each files as link (link.href)}
	<a href={link.download ? link.href : resolve(link.href)} download={link.download}>Open</a>
{/each}
{#each groups as group (group)}
	{#if group.external}
		{#each group.links as link (link.href)}
			<a href={link.href}>Group</a>
		{/each}
	{/if}
{/each}

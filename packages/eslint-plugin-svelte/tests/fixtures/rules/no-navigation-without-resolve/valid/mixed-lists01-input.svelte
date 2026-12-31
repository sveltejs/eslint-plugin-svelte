<script>
	import { goto } from '$app/navigation';
	import { resolve } from '$app/paths';

	const links = [{ href: '/test' }, { href: null }];
	const pages = [
		{ href: '/test', ready: false },
		{ href: resolve('/about'), ready: true }
	];
	const external = [{ href: '/test' }, { href: 'https://svelte.dev' }];
	const searches = [{ href: '/test' }, { href: '/search?q=1' }];
</script>

{#each links as link (link)}
	<a href={link.href?.startsWith('/') ? resolve(link.href) : link.href}>No URL</a>
	<a href={link.href}>Without a condition</a>
{/each}
{#each pages as page (page.href)}
	{@const go = () => goto(page.href)}
	<button onclick={page.ready ? go : () => goto(resolve(page.href))}>Arrow function</button>
{/each}
{#each external as link (link.href)}
	<a href={link.href ?? '/home'}>The fallback is not used</a>
{/each}
{#each searches as search (search.href)}
	<a href={search.href.includes('?') ? resolve(search.href) + '&page=2' : resolve(search.href)}
		>Query</a
	>
{/each}

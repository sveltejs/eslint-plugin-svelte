<script>
	import { resolve } from '$app/paths';

	const links = [{ href: '/home' }, { title: 'Help' }];
	const pages = [{ href: '/search?q=kit' }, { href: 'https://svelte.dev', external: true }];
</script>

{#each links as link (link)}
	{#if !link.href}<a href="#help" {...link}>Help</a>{/if}
{/each}
{#each pages as page (page.href)}
	<a href={page.external ? page.href : resolve(page.href) + '&page=2'}>Next</a>
{/each}

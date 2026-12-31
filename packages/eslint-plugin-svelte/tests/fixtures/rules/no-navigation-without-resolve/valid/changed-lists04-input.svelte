<script>
	import { change } from './change.js';

	const sections = [{}, { items: [{ href: '/about' }] }];
	const links = [{ href: '/home' }, { href: '/a' }];
	let index = 0;
	change(links[index]);

	const others = [{ href: '/home' }, { href: '/a' }];
	others[index].href = 'https://svelte.dev';
</script>

{#each sections as { items = [] }}
	{change(items)}
	{#each items as item}
		<a href={item.href}>Changed</a>
	{/each}
{/each}
{#each links as link (link.href)}
	<a href={link.href}>Changed</a>
{/each}
{#each others as link (link.href)}
	<a href={link.href}>Changed</a>
{/each}

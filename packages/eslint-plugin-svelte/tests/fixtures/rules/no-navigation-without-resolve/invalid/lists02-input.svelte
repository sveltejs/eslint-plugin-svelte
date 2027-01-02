<script>
	import { goto } from '$app/navigation';

	let { active } = $props();
	const mixed = [{ href: '/home' }, { href: 'https://svelte.dev' }];
	const paths = ['/docs', '/about'];
	const more = [...paths, '/help'];
	const links = [{ href: '/home', label: 'Home' }, { href: '/about' }];
</script>

{#each mixed as item (item.href)}
	{@const href = item.href}
	<a {href}>Alias</a>
	<button
		onclick={() => {
			goto(item.href);
		}}>Go</button
	>
{/each}
<a href={paths[0]}>Original of {more.length}</a>
{#if paths.includes(active)}<p>In menu</p>{/if}
{#each links as { href, label = 'Open' } (href)}
	<a {href}>{label}</a>
{/each}
{#each links as { href, ...rest } (href)}
	<a {...rest} {href}>Rest</a>
{/each}
<a href={links[0].href}>Home</a>

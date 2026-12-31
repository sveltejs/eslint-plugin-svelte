<script>
	import { resolve } from '$app/paths';
	import { change } from './change.js';

	let { data, loggedIn } = $props();
	const links = [{ href: '/home' }, { href: '/blog' }];
	for (let i = 0; i < links.length; i++) {
		links[i].href = resolve(links[i].href);
	}
	const shared = [{ href: '/home' }];
	const copy = [...shared];
	copy[0].href = data.href;
	const nested = { home: { href: '/home' }, ...data.routes };
	nested[data.key].href = data.href;
	const rested = [{ link: { href: '/home' } }];
	const passed = [{ href: '/home' }];
	change(...passed);
	const target = loggedIn ? { href: '/profile' } : null;
	const link = target && { href: resolve(target.href) };
	const mixed = [{ href: '/docs' }, { href: 'https://svelte.dev', external: true }];
</script>

{#each links as item (item)}
	<a href={item.href}>Dynamic index</a>
{/each}
<a href={shared[0].href}>Copy</a>
<a href={nested.home.href}>Dynamic key</a>
{#each rested as { ...rest } (rest)}
	<input bind:value={rest.link.href} />
{/each}
<a href={rested[0].link.href}>Rest</a>
<a href={passed[0].href}>Passed</a>
<a href={link?.href}>Left side of &&</a>
{#each mixed as item (item.href)}
	{@const href = item.href}
	{#if item.external}<a {href}>Alias</a>{/if}
	<button
		onclick={() => {
			if (!item.external) return;
			location.assign(item.href);
		}}>Go</button
	>
{/each}

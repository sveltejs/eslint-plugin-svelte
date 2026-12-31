<script>
	import { resolve } from '$app/paths';
	import { change } from './change.js';

	let { data } = $props();
	let links = $state([{ href: '/home' }]);
	const rest = [{ href: '/first' }, { href: '/second' }];
	const [first, ...others] = rest;
	others[0].href = resolve('/second');
	const inner = { href: '/home' };
	const outer = [inner];
	outer[0].href = data.href;
	const late = [{ href: '/home' }];
	let alias;
	alias = late;
	alias[0].href = data.href;
	const passed = [{ href: '/home' }];
	change(passed[data.index]);
	const mixed = [{ href: '/about' }, { href: 'https://example.org', external: true }];
</script>

{#each [...links] as link (link)}
	<input bind:value={link.href} />
{/each}
<a href={links[0].href}>Copy in each</a>
<a href={rest[1].href} title={first.title}>Array rest</a>
<a href={inner.href}>In a list</a>
<a href={late[0].href}>Assigned later</a>
<a href={passed[0].href}>Unknown item</a>
{#each mixed as link (link.href)}
	<a href={(link.external && link.href) || '#'}>Guarded</a>
{/each}

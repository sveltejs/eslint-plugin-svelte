<script>
	import { change } from './change.js';

	const bound = [{ href: '/home' }];
	const custom = { links: { href: '/home', length: { value: 1 } } };
	const emptied = [{ href: '/home' }];
	emptied.length = 0;
	const acted = [{ href: '/home', options: {} }];
	const state = $state([{ href: '/home' }]);
	const first = $derived(state[0]);
	first.href = change();
	const source = [{ href: '/home' }];
	const copy = $state(source);
	change(copy);
	const by = [{ href: '/home' }];
	const byFirst = $derived.by(() => by[0]);
	change(byFirst);
	change(custom.links.length);
</script>

{#each bound as link (link)}
	<input bind:value={link.href} />
	<a href={link.href}>Home</a>
{/each}
<a href={custom.links.href}>Home</a>
<a href={emptied[0].href}>Home</a>
<a href={first.href}>Home</a>
<a href={state[0].href}>Home</a>
<a href={source[0].href}>Home</a>
<a href={by[0].href}>Home</a>
{#each acted as link (link)}
	<a use:change={link} href={link.href}>Home</a>
{/each}

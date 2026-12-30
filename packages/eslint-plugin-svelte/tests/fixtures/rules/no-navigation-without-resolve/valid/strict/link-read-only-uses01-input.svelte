<script>
	import { resolve } from '$app/paths';
	import { formatCount, track } from './format.js';

	const links = [{ href: resolve('/home'), active: true, color: 'red', onclick: () => {} }];
	const others = [{ href: resolve('/home'), active: true }];
	const counted = [{ href: resolve('/home') }];
	const shown = $derived(formatCount(counted.length));
	const count = counted.length;
	formatCount(count);
	formatCount(counted?.length);
</script>

{#each links as link (link.href)}
	<a
		class:active={link.active}
		class:both={link.active && link.color}
		style:color={link.color}
		on:click={link.onclick}
		use:track={link.color}
		href={link.href}>Home</a
	>
{/each}
{#each others as { href, active } (href)}
	<a class:active {href}>Home</a>
{/each}
<span>{formatCount(counted.length)} {shown}</span>
{#each counted as item (item.href)}
	<a href={item.href}>Home</a>
{/each}

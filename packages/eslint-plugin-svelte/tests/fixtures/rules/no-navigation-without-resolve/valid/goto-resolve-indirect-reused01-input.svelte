<script>
	import { goto } from '$app/navigation';
	import { resolve } from '$app/paths';
	import * as p from '$app/paths';

	const r = resolve;
	const r2 = r;
	const ns = p;
	const ns2 = ns;
	const { asset: a } = ns2;
	const home = r('/');
	const nav = [
		{ label: 'Home', href: home },
		{ label: 'Logo', href: home }
	];
	const links = [r2('/a'), r2('/b')];
	let cond = true;

	goto(cond ? r2('/a') : r2('/b'));
	goto(cond ? home : home);
	goto(ns2.resolve('/c'));
	goto(ns2['asset']('/d'));
	goto(a('/e'));
</script>

{#each nav as item}
	<a href={item.href}>{item.label}</a>
{/each}
{#each links as link}
	<a href={link}>{link}</a>
{/each}
{#if cond}
	{@const tagR = r}
	{@const tagNs = p}
	<a href={tagR('/f')}>f</a>
	<a href={tagNs.asset('/g')}>g</a>
{/if}

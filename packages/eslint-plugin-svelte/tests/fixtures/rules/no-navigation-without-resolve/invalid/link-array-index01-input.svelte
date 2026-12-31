<script>
	import { resolve } from '$app/paths';

	let { index } = $props();
	const links = [resolve('/home'), '/backend'];
</script>

<a href={links.at(-1)}>Home</a>
<a href={links.at(index)}>Home</a>
<a href={links[index]}>Home</a>
<a href={links.at(5) ?? '/fallback'}>Home</a>
<a href={links.toReversed()[0]}>Home</a>
{#each links.slice(1) as href (href)}
	<a {href}>Home</a>
{/each}
{#each links.slice(index) as href (href)}
	<a {href}>Home</a>
{/each}

<script>
	let links = $state([{ href: '/home' }]);
	const first = $derived(links[0]);
	const nav = $derived(links);
	const byFirst = $derived.by(() => links[0]);
	const plain = { href: '/home' };
	const raw = $state.raw(plain);
	const wrapped = $state({ link: plain });
</script>

<a href={first.href}>Home</a>
{#each nav as link (link.href)}
	<a href={link.href}>Home</a>
{/each}
<a href={byFirst.href}>Home</a>
<a href={raw.href}>Home</a>
<a href={wrapped.link.href}>Home</a>

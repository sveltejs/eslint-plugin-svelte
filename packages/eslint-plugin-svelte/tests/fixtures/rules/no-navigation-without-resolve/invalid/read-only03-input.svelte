<script>
	const links = [{ href: '/home' }, { href: '/about' }];
	let current = links[0];
</script>

{#each links as link (link.href)}
	<a
		href={link.href}
		class:active={current === link}
		class:first={links.indexOf(link) === 0}
		on:click={() => (current = link)}>Go</a
	>
{/each}

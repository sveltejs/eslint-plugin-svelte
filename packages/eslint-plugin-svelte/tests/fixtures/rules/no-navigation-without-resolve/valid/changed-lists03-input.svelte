<script>
	const links = [{ href: '/home' }];
	let current = $state(links[0]);
	function change(href) {
		current.href = href;
	}
</script>

{#each links as link (link.href)}
	<a href={link.href} onclick={() => (current = link)}>Go</a>
{/each}
<button onclick={() => change('https://svelte.dev')}>Change</button>

<script>
	const links = [{ id: 'home', href: '/home', tags: ['Svelte', 'Kit'] }];
	let favorites = $state({ home: true });

</script>

{#each links as link (link.id)}
	<a href={link.href} title="Tags: {link.tags}">Text with an array</a>
	<button
		onclick={() => {
			const { [link.id]: removed, ...rest } = favorites;
			favorites = rest;
		}}>Remove</button
	>
{/each}

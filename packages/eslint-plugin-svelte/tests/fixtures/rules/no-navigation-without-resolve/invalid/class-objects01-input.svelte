<script>
	const links = [{ href: '/home', children: ['a'], classes: { active: true } }];
</script>

{#each links as link (link.href)}
	<a href={link.href} class:group={link.children} class={link.classes}>{link.href}</a>
{/each}

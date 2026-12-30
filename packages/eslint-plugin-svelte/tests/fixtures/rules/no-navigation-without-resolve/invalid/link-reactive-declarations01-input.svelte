<script>
	export let id;
	$: href = '/home' + '?id=' + id;
	$: links = [{ href: '/home' }];
	$: changed = '/home';
	$: ({ first } = { first: '/home' });
	function change() {
		changed = '/home' + '#top';
	}
</script>

<a {href} on:click={change}>Item</a>
{#each links as link (link.href)}
	<a href={link.href}>Item</a>
{/each}
<a href={changed}>Item</a>
<a href={first}>Item</a>

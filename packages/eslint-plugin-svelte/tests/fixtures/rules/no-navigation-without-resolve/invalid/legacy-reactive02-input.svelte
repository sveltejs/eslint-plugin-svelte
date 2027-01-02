<script>
	export let id;
	$: links = [{ href: '/items/' + id }];
	$: changed = [{ href: '/items/' + id }];
	function change() {
		changed[0].href = id;
	}
</script>

{#each links as link (link.href)}
	<a href={link.href}>Item</a>
{/each}
<a href={changed[0].href} on:click={change}>Changed</a>

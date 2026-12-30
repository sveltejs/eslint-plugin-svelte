<script>
	import { resolve } from '$app/paths';
	export let id;
	$: href = resolve('/home') + '?id=' + id;
	$: links = [{ href: resolve('/home') }];
	$: changed = resolve('/home');
	$: ({ first } = { first: resolve('/home') });
	function change() {
		changed = resolve('/home') + '#top';
	}
</script>

<a {href} on:click={change}>Item</a>
{#each links as link (link.href)}
	<a href={link.href}>Item</a>
{/each}
<a href={changed}>Item</a>
<a href={first}>Item</a>

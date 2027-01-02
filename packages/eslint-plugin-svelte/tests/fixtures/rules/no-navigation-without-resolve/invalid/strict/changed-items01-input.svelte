<script>
	import { resolve } from '$app/paths';

	let paths = [resolve('/home')];
	let links = [{ href: resolve('/home') }];
</script>

{#each paths as path}
	<input value={path} on:input={(event) => (path = event.currentTarget.value)} />
{/each}
{#each links as { href }}
	<input value={href} on:input={(event) => (href = event.currentTarget.value)} />
{/each}
<a href={paths[0]}>Item</a>
<a href={links[0].href}>Property of an item</a>

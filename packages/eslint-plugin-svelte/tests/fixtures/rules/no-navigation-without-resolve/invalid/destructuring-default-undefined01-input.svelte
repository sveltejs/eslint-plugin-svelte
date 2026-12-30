<script>
	import { resolve } from '$app/paths';

	let { cond } = $props();
	const home = resolve('/');
	const links = [{ href: null }, { href: undefined }];
	const { href: maybe = '/home' } = { href: cond ? undefined : resolve('/blog') };
</script>

{#each links as { href = home } (href)}
	<a href={href ?? '/fallback'}>Open</a>
{/each}
<a href={maybe}>Open</a>

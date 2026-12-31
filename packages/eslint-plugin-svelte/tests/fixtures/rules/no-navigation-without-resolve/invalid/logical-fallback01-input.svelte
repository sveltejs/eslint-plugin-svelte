<script>
	import { resolve } from '$app/paths';

	let { useBase, item } = $props();
	const links = [];
	const first = links[0] ?? { href: '/fallback' };
	const other = item || { href: '/fallback' };
	const buildUrl = $derived(useBase ? resolve : null);
	const paths = $derived(useBase ? { resolve } : null);
</script>

<a href={first.href}>Missing item</a>
<a href={other.href}>Unknown item</a>
<a href={buildUrl?.('/docs') ?? '/docs'}>Optional call</a>
<a href={paths?.resolve('/docs') ?? '/docs'}>Optional object</a>

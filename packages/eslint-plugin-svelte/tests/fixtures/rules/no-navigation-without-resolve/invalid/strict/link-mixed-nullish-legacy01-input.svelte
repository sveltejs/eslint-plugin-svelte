<script>
	import { resolve } from '$app/paths';

	export let ok;
	export let data;
	const href = ok ? resolve('/home') : undefined;
</script>

<!-- Svelte 3 and 4 write `undefined` here. -->
<a href="{href}?q=1">Go</a>
<a href="/search?q={data.q}">Search</a>

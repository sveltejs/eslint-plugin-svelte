<script>
	import { resolve } from '$app/paths';

	let { ok } = $props();
	const href = ok ? resolve('/home') : undefined;
	const suffix = ok ? '#top' : null;
</script>

<a href="{href}?q=1">Go</a>
<a href="{resolve('/home')}{suffix}">Go</a>
<a {href}>Go</a>

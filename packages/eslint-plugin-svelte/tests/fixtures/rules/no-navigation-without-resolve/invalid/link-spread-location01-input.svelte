<script>
	import { resolve } from '$app/paths';

	let { active } = $props();
</script>

<a href="/raw" {...active && { href: resolve('/test') }}>Reported at href</a>
<a href={resolve('/test')} {...active && { href: '/raw' }}>Reported at the spread</a>

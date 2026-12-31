<script>
	import { resolve } from '$app/paths';

	let { active } = $props();
</script>

<a href={resolve('/test')} {...active && { href: '/raw' }}>Sets it in some cases</a>

<script>
	import { resolve } from '$app/paths';

	let { active } = $props();
</script>

<a href={active && resolve('/test')}>Falsy values are not checked</a>
<a href={active ? resolve('/test') : undefined}>Can be omitted</a>

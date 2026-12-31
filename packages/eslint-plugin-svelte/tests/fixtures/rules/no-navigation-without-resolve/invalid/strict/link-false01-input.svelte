<script>
	import { resolve } from '$app/paths';

	let { active } = $props();
</script>

<a href={active && resolve('/test')}>Can be the text false</a>
<a href={active ? resolve('/test') : undefined}>Can be omitted</a>

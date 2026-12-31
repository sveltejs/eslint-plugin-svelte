<script>
	import { resolve } from '$app/paths';

	let { ok } = $props();
</script>

<a href="{ok ? '#top' : null}/home">Home</a>
<a href="{resolve('/home')}{ok ? '#top' : null}">Home</a>

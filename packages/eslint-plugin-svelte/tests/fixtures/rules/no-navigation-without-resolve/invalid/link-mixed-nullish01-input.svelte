<script>
	let { ok } = $props();
</script>

<a href="{ok ? '#top' : null}/about">About</a>
<a href="{undefined}/about">About</a>

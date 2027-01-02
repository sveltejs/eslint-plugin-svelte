<script>
	let { active } = $props();
</script>

<a href="/raw" {...active && { rel: 'external' }}>Not always external</a>

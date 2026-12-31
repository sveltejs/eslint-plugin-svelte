<script>
	const compact = false;
</script>

<!-- Svelte writes these values as class names. -->
<b class={compact && 'compact'}>1</b>
<b class="{compact && 'compact'} ">2</b>
<b class={0}>3</b>

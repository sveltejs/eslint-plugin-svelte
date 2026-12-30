<script>
	const handler = () => {};
</script>

<!-- eslint-disable-next-line svelte/no-at-html-tags -->
<button on:click={handler}>a</button>
<!-- eslint-disable-next-line svelte/no-event-directive -->
<p>text</p>
<button on:click={handler}>b</button>

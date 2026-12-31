<script>
	const base = 'btn rounded';
	let { rounded, extra } = $props();
</script>

<button class="rounded {extra}" class:rounded>No suggestion</button>
<button class={['btn rounded', extra]} class:rounded>Suggestion with a note</button>
<button class={base} class:rounded>Suggestion with a note</button>

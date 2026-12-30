<script>
	const { data } = $props();
	let attrs = $state(data.attrs);
	$effect(() => {
		attrs = data.attrs;
	});
	let option = $state(data.option);
	$effect(() => {
		option = data.option;
	});
	let selected = $state();
</script>

<input type="radio" bind:group={selected} {...attrs} />
<select bind:value={selected}><option {...option}>a</option></select>
<button onclick={() => (selected.name = 'a')}>a</button>

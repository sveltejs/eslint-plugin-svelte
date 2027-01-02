<script>
	let { id } = $props();
	let data = $state();

	async function update() {
		data = await load(id);
	}

	$effect(() => {
		document.onclick = async () => {
			data = await load(id);
		};
	});
</script>

<button onclick={update}>{data}</button>

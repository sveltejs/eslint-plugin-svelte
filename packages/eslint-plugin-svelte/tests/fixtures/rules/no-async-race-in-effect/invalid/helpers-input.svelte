<script>
	let { id } = $props();
	let data = $state();

	function setData(result) {
		data = result;
	}

	$effect(() => {
		load(id).then(setData);
	});

	function isValid(result) {
		return result.ok;
	}

	$effect(() => {
		load(id).then((result) => {
			if (!isValid(result)) return;
			data = result;
		});
	});

	async function parse(response) {
		data = await response.json();
	}

	$effect(() => {
		const current = id;
		fetch(current).then((response) => {
			if (current !== id) return;
			parse(response);
		});
	});
</script>

{data}

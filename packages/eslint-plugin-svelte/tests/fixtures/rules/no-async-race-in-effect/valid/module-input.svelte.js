export function createStore(getId) {
	const id = $derived(getId());
	let data = $state();
	let backup = $state();

	async function refresh() {
		data = await load();
	}

	$effect(() => {
		load(id).then(() => {
			backup = data;
		});
	});

	$effect(() => {
		load(id).then((result) => {
			if (data === result) return;
			backup = result;
		});
	});

	return { refresh };
}

<script>
	import { getAbortSignal } from 'svelte';

	let { id } = $props();
	let data = $state();

	$effect(() => {
		fetch(id, { signal: getAbortSignal() }).then((result) => {
			data = result;
		});
	});

	async function load() {
		data = await fetch(id, { signal: getAbortSignal() });
	}

	$effect(() => {
		load();
	});
</script>

{data}

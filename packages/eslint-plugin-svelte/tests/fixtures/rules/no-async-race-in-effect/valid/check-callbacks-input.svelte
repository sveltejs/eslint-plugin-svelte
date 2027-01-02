<script>
	import { untrack } from 'svelte';

	let { id } = $props();
	let data = $state();

	$effect(() => {
		const current = id;
		load(current).then((result) => {
			if (current !== id) return;
			untrack(() => {
				data = result;
			});
		});
	});

	$effect(() => {
		const current = id;
		load(current).then((result) => {
			data = current === id ? result : data;
		});
	});
</script>

{data}

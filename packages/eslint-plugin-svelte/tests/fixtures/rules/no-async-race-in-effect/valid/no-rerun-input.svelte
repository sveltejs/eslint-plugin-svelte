<script>
	import { untrack } from 'svelte';

	let { id } = $props();
	let data = $state();

	$effect(() => {
		load('/users').then((result) => {
			data = result;
		});
	});

	// It only depends on what it sets itself.
	$effect(() => {
		if (!data) {
			load('/users').then((result) => {
				data = result;
			});
		}
	});

	$effect(() => {
		untrack(() => {
			load(id).then((result) => {
				data = result;
			});
		});
	});

	$effect(() => {
		(async () => {
			await tick();
			data = await load(id);
		})();
	});
</script>

{data}

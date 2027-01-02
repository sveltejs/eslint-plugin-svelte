<script>
	import { untrack } from 'svelte';

	let { id } = $props();
	let data = $state();

	$effect(() => {
		(async () => {
			if (!id) return;
			const result = await load(id);
			untrack(() => {
				data = result;
			});
		})();
	});
</script>

{data}

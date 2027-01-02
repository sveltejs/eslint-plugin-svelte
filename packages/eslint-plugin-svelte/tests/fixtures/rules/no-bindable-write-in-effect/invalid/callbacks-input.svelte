<script>
	import { untrack } from 'svelte';

	let { id, value = $bindable() } = $props();

	$effect(() => {
		untrack(() => {
			value = id;
		});
		id.forEach((item) => {
			value = item;
		});
		(() => {
			value = id;
		})();
		if (id) {
			value = id;
		}
	});
</script>

{value}

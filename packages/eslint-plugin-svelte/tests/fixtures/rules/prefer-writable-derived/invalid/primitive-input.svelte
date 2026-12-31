<script>
	import Child from './Child.svelte';

	const { data } = $props();

	let open = $state(data.count > 0);
	$effect(() => {
		open = data.count > 0;
	});
	function close() {
		open = false;
	}
	data.save(open, close);
</script>

<input type="checkbox" bind:checked={open} />
<Child {open} />

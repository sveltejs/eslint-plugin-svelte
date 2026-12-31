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

	let name = $state(String(data.name));
	$effect(() => {
		name = String(data.name);
	});
	function clear() {
		name = data.empty ? undefined : null;
	}
	data.save(open, close, name, clear);
</script>

<input type="checkbox" bind:checked={open} />
<input bind:value={name} />
<Child {open} {name} />

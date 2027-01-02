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

	let count = $state(0);
	$effect(() => {
		count = data.user && data.user.count + 1;
	});
	function add() {
		count += data.step;
	}

	let name = $state(String(data.name));
	$effect(() => {
		name = String(data.name);
	});
	function clear() {
		name = data.empty ? undefined : null;
	}
	data.save(open, close, name, clear, count, add);
</script>

<input type="checkbox" bind:checked={open} />
<input bind:value={name} />
<p contenteditable bind:innerText={name}></p>
<svelte:window bind:scrollY={count} />
<Child {open} {name} />

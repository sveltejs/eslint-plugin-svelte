<script>
	import Child from './Child.svelte';
	const { data } = $props();
	let selected = $state(data.count * 2);
	$effect(() => {
		selected = data.count * 2;
	});
	let group = $state(data.count * 2);
	$effect(() => {
		group = data.count * 2;
	});
	let value = $state(data.count * 2);
	$effect(() => {
		value = data.count * 2;
	});
	const options = $state([{ name: 'a' }]);
</script>

<select bind:value={selected}><option value={options[0]}>a</option></select>
<input type="radio" value={options[0]} bind:group />
<Child bind:value />
<Child {selected} {group} />
<button onclick={() => (value.name = 'b')}>b</button>

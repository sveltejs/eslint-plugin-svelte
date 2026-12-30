<script lang="ts">
	import Child from './Child.svelte';
	const { data }: { data: any } = $props();
	let box = $state(data.box);
	$effect(() => {
		box = data.box;
	});
	let item = $state(data.item);
	$effect(() => {
		item = data.item;
	});
	const { length } = item;
</script>

<Child length={box.length} />
<button onclick={() => (length.value = 1)}>{item.length.value}</button>

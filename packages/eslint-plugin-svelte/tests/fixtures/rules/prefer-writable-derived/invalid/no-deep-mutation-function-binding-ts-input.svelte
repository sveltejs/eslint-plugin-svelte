<script lang="ts">
	const { data }: { data: { name: string; box: { name: string } } } = $props();

	let name = $state(data.name);
	$effect(() => {
		name = data.name;
	});
	let box = $state(data.box);
	$effect(() => {
		box = data.box;
	});
</script>

<input bind:value={() => name, (value) => (name = value.toLowerCase())} />
<input bind:value={() => box.name, (value) => (box = { ...box, name: value })} />

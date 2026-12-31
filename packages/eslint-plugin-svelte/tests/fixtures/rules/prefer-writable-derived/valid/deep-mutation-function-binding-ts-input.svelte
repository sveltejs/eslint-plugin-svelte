<script lang="ts">
	import Child from './Child.svelte';

	const { data }: { data: { box: any } } = $props();

	let a = $state(data.box);
	$effect(() => {
		a = data.box;
	});
	let b = $state(data.box);
	$effect(() => {
		b = data.box;
	});
	let c = $state(data.box);
	$effect(() => {
		c = data.box;
	});
</script>

<Child bind:value={() => a, (value) => (a = value)} />
<select bind:value={() => b, (value) => (b = value)}></select>
<input bind:value={() => c.name, (value) => (c.name = value)} />

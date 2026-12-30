<script>
	import Child from './Child.svelte';
	const { data } = $props();
	let dict = $state(data.dict);
	$effect(() => {
		dict = data.dict;
	});
	let settings = $state(data.settings);
	$effect(() => {
		settings = data.settings;
	});
	let list = $state(data.list);
	$effect(() => {
		list = data.list;
	});
	const entries = $derived(Object.entries(settings).filter(([, value]) => value.visible));
	for (const [index, item] of list.entries()) data.log(index, item.name === 'a');
</script>

{#each Object.entries(dict) as [id, row]}
	<Child {id} />
	<p>{row.name}</p>
{/each}
{#each entries as [key, value]}
	<Child {key} />
	<p>{value.name}</p>
{/each}

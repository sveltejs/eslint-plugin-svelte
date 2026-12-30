<script lang="ts">
	const { data }: { data: any } = $props();
	let draft = $state(data.draft);
	$effect(() => {
		draft = data.draft;
	});
	let name = $state(data.name);
	$effect(() => {
		name = data.name;
	});
	let items = $state(data.items);
	$effect(() => {
		items = data.items;
	});
	const labels = $derived(items.filter((item): item is string => item !== null));
</script>

<input bind:value={draft!} />
<input bind:value={name as string} />
<p>{labels.join(', ')}</p>

<script lang="ts">
	import Child from './Child.svelte';
	const { data }: { data: any } = $props();
	let name = $state(String(data.name).trim());
	$effect(() => {
		name = String(data.name).trim();
	});
	let count = $state(Object.keys(data.map).length);
	$effect(() => {
		count = Object.keys(data.map).length;
	});
	let known = $state(['a', 'b'].includes(data.type));
	$effect(() => {
		known = ['a', 'b'].includes(data.type);
	});
	let title = $state(data.title.trim());
	$effect(() => {
		title = data.title.trim();
	});
</script>

<Child {name} {count} {known} />
<p>{title}</p>

<script lang="ts">
	import Child from './Child.svelte';

	const { data } = $props();

	let mode = $state('idle');
	$effect(() => {
		mode = data.loading ? ('busy' as const) : ('idle' as const);
	});

	let isList = $state(Array.isArray(data.list));
	$effect(() => {
		isList = Array.isArray(data.list);
	});

	let count = $state(Number.parseInt(data.count, 10));
	$effect(() => {
		count = Number.parseInt(data.count, 10);
	});
</script>

<Child {mode} {isList} {count} />

<script>
	import Child from './Child.svelte';
	const { data } = $props();
	let theme = $state(data.theme);
	$effect(() => {
		theme = data.theme;
	});
	let colors = $state(data.colors);
	$effect(() => {
		colors = data.colors;
	});
</script>

<Child --color={theme.primary} />
<svelte:component this={Child} --color={colors.primary} />

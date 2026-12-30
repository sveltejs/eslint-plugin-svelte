<script>
	import Child from './Child.svelte';
	const { data } = $props();
	let visible = $state(data.rows.length > 0);
	$effect(() => {
		visible = data.rows.length > 0;
	});
	let title = $state(data.title.trim());
	$effect(() => {
		title = data.title.trim();
	});
	let width = $state(data.width && data.width * 2);
	$effect(() => {
		width = data.width && data.width * 2;
	});
</script>

<input type="checkbox" bind:checked={visible} />
<input bind:value={title} />
<svelte:window bind:innerWidth={width} />
<Child {visible} {title} {width} />

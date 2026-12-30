<script>
	import Child from './Child.svelte';
	const { data } = $props();
	let visible = $state(data.rows.length > 0);
	$effect(() => {
		visible = data.rows.length > 0;
	});
	let title = $state(String(data.title).trim());
	$effect(() => {
		title = String(data.title).trim();
	});
	let width = $state(data.width && data.width * 2);
	$effect(() => {
		width = data.width && data.width * 2;
	});
</script>

<input type="checkbox" bind:checked={visible} />
<input bind:value={title} />
<textarea bind:value={width}></textarea>
<Child {visible} {title} {width} />

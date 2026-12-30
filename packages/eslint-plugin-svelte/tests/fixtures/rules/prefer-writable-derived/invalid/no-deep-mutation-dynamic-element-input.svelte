<script>
	const { data } = $props();
	let Icon = $state(data.Icon);
	$effect(() => {
		Icon = data.Icon;
	});
	let item = $state(data.item);
	$effect(() => {
		item = data.item;
	});
	let page = $state(data.page);
	$effect(() => {
		page = data.page;
	});
	let tag = $state(data.tag);
	$effect(() => {
		tag = data.tag;
	});
</script>

<Icon />
<item.Icon />
<svelte:component this={page.Component} />
<svelte:element this={tag.name}></svelte:element>

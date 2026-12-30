<script>
	let { enabled, widget } = $props();
	const Panel = enabled ? widget : null;
</script>

<svelte:component this={Panel} let:Panel>
	<Panel />
</svelte:component>
<svelte:component this={Panel}>
	{@const Panel = widget}
	<Panel />
</svelte:component>

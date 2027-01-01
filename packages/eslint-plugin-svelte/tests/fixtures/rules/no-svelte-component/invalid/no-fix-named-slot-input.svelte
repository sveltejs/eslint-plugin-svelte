<script>
	import Parent from './Parent.svelte';

	let { enabled, widget } = $props();
	const Panel = enabled ? widget : null;
</script>

<!-- `Panel` in the named slots is the variable in the script. -->
<Parent let:Panel>
	<svelte:component this={Panel} slot="header" />
	<div slot="footer">
		<svelte:component this={Panel} />
	</div>
	<Panel />
</Parent>

<Parent>
	{@const Panel = widget}
	<svelte:component this={Panel} slot="header" />
	<Panel />
</Parent>

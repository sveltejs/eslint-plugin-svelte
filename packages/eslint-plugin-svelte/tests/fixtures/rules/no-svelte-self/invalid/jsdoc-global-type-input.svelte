<script>
	// @ts-check
	/** @type {{ node: JsdocGlobalTypeInput }} */
	let { node } = $props();
</script>

{#each node.children as child (child.name)}
	<svelte:self node={child} />
{/each}

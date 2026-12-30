<script>
	// @ts-check
	/** @import { JsdocTypeNameInput } from './types' */
	/** @type {{ node: JsdocTypeNameInput }} */
	let { node } = $props();
</script>

{#each node.children as child (child.name)}
	<svelte:self node={child} />
{/each}

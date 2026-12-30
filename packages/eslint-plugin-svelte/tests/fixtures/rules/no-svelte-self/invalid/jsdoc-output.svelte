<script>
	// About this component

	import JsdocInput from './jsdoc-input.svelte';
	/** @type {{ depth: number }} */
	// @ts-expect-error
	let { depth } = $props();
</script>

{#if depth > 0}
	<JsdocInput depth={depth - 1} />
{/if}

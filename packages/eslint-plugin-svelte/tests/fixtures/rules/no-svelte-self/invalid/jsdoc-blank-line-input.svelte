<script>
	// @ts-check
	// Header

	/** @type {number} */

	export let depth;
</script>

{#if depth > 0}
	<svelte:self depth={depth - 1} />
{/if}

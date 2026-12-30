<script>
	// @ts-check
	// Header

	import JsdocBlankLineInput from './jsdoc-blank-line-input.svelte';
	/** @type {number} */

	export let depth;
</script>

{#if depth > 0}
	<JsdocBlankLineInput depth={depth - 1} />
{/if}

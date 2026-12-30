<script>
	// @ts-check
	import TsCheckInput from './ts-check-input.svelte';
	/** @type {{ depth: number }} */
	let { depth } = $props();
</script>

{#if depth > 0}
	<TsCheckInput depth={depth - 1} />
{/if}

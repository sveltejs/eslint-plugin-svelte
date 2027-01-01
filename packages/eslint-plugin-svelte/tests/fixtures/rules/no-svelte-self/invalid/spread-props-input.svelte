<script>
	export let depth;
</script>

{#if depth > 0}
	<svelte:self {...$$props} depth={depth - 1} />
	<svelte:self {...{ ...$$restProps }} depth={depth - 1} />
{/if}

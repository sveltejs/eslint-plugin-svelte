<script>
	export let depth;
	$: childProps = { ...$$props, depth: depth - 1 };
</script>

{#if depth > 0}
	<svelte:self {...childProps} />
{/if}

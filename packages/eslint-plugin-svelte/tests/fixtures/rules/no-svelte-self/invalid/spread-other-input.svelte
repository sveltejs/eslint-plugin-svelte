<script>
	export let depth;
	$: childProps = { depth: depth - 1 };
</script>

{#if depth > 0}
	<svelte:self {...childProps} on:select={() => {}} />
{/if}

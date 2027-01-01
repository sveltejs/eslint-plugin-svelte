<script>
	export let depth;
</script>

<slot value={depth} />
{#if depth > 0}
	<svelte:self depth={depth - 1}><slot value={0} /></svelte:self>
	<svelte:self depth={depth - 1} let:value>{value}</svelte:self>
{/if}

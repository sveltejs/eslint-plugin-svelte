<svelte:options preserveWhitespace={false} />

<script>
	let items = [];
</script>

<!-- `<svelte:options>` overrides `preserveWhitespace` of the Svelte config -->
{#if items.length}
	{#each items as item}
		<p>{item}</p>
	{/each}
{:else}
	<p>No items</p>
{/if}

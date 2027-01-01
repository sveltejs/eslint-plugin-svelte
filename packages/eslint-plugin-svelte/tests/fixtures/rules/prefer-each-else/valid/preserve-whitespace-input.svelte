<svelte:options preserveWhitespace />

<script>
	let items = [];
</script>

<!-- Svelte keeps the whitespace next to the `{#each}` block -->
{#if items.length}
	{#each items as item}
		<p>{item}</p>
	{/each}
{:else}
	<p>No items</p>
{/if}

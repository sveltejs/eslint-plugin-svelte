<svelte:options preserveWhitespace />

<script>
	let items = [];
</script>

<!-- Nothing next to the `{#each}` block -->
<ul>
	{#if items.length}{#each items as item}<li>{item}</li>{/each}{:else}<li>None</li>{/if}
</ul>

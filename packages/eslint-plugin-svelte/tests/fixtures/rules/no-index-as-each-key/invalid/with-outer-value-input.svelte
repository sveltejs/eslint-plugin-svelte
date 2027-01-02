<script>
	export let items;
	export let prefix;
</script>

{#each items as item, i (`${prefix}-${i}`)}<p>{item}</p>{/each}

{#each items as row, r (row.id)}
	{#each row.cells as cell, c (`${r}-${c}`)}<p>{cell}</p>{/each}
{/each}

<script>
	export let items;
</script>

{#each items as item, i (item.id)}<p>{i}</p>{/each}

{#each items as item, i (item)}<p>{i}</p>{/each}

{#each items as { id }, i (id)}<p>{i}</p>{/each}

{#each items as i, j (i)}<p>{j}</p>{/each}

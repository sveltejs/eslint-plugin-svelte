<script>
	export let items;
</script>

{#each items as item, i (`${item.name}-${i}`)}<p>{i}</p>{/each}

{#each items as item, i (item.name + i)}<p>{i}</p>{/each}

{#each items as item, i (item.id ?? i)}<p>{i}</p>{/each}

{#each items as item, i (items[i].id)}<p>{item}</p>{/each}

{#each items as item, i (getKey(i))}<p>{item}</p>{/each}

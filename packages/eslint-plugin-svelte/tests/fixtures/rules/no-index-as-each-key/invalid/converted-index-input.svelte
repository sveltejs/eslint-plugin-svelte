<script>
	export let items;
</script>

{#each items as item, i (`item-${i}`)}<p>{item}</p>{/each}

{#each items as item, i ('item-' + i)}<p>{item}</p>{/each}

{#each items as item, i (i + 1)}<p>{item}</p>{/each}

{#each items as item, i (String(i))}<p>{item}</p>{/each}

{#each items as item, i (i.toString())}<p>{item}</p>{/each}

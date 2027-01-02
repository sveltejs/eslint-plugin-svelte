<script>
	export let items;
	export let other;
</script>

{#each items as item, i (other)}<p>{i}{item}</p>{/each}

{#each items as item, i (item.id)}
	{#each item.children as child, j (i)}<p>{j}{child}</p>{/each}
{/each}

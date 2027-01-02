<script>
	export let items;
</script>

{#each items as item, i (i)}
	{@const name = item.name}
	<p>{name}</p>
{/each}

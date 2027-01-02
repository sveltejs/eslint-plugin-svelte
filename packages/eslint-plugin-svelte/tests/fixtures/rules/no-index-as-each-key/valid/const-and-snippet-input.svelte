<script>
	export let items;
</script>

{#each items as item, i (i)}
	{@const page = i + 1}
	<p>{page}</p>
{/each}

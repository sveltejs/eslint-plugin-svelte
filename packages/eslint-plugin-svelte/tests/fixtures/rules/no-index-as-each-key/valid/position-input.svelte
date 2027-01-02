<script>
	export let items;
	export let start;
</script>

{#each items.slice(start) as item, i (start + i)}<p>{item}</p>{/each}

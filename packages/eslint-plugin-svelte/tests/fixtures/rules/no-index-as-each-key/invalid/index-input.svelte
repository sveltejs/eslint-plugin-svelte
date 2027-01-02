<script>
	export let items;
</script>

{#each items as item, i (i)}<input value={item} />{/each}

{#each items as { name }, i (i)}<input value={name} />{/each}

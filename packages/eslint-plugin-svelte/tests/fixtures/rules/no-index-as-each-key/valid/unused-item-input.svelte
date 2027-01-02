<script>
	export let items;
</script>

{#each Array(8) as _, i (i)}<p>{i}</p>{/each}

{#each items as item, i (i)}<hr />{/each}

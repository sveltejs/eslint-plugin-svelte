<script>
	export let items;
</script>

{#each items as item}<p>{item}</p>{/each}

{#each items as item, i}<p>{i}{item}</p>{/each}

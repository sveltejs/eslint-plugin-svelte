<script>
	export let offset = 0;
</script>

{#each ['A', 'B'] as row, i}
	<p id={`row-${offset + i + 1}`}>{row}</p>
	<b id={`cell-${1 + offset + i}`}>{row}</b>
{/each}

<style>
	#row-2 {
		color: blue;
	}

	#cell-2 {
		color: blue;
	}
</style>

<script>
	let { a } = $props();
</script>

{#each [1, 2] as i (i)}
	<b class="btn-{`s${a}`}">1</b>
{/each}
<b>2</b>

<style>
	/* Only a part of a class name, so no element has it. */
	.btn- {
		color: red;
	}

	.small {
		color: red;
	}
</style>

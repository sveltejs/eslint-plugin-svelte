<script>
	let { a } = $props();
</script>

{#each [1, 2] as i (i)}
	<b class="whole btn-{`s${a}`} {`${a}s`}-outline">1</b>
	<i class="x-{'y'}-z">2</i>
{/each}
<b>3</b>
<i>4</i>

<style>
	.whole {
		color: red;
	}

	.btn-small {
		color: red;
	}

	.xs-outline {
		color: red;
	}

	.x-y-z {
		color: red;
	}
</style>

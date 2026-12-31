<script>
	let { a } = $props();
</script>

<!-- Every class below may be on more than one element. -->
{#each [1, 2] as i (i)}
	<b class="btn-{`s${a}`}">1</b>
	<b class="{`${a}s`}-outline">2</b>
	<b class="base{` ${a}`}">3</b>
{/each}
<b>4</b>

<style>
	.btn-small {
		color: red;
	}

	.xs-outline {
		color: red;
	}

	.base {
		color: red;
	}
</style>

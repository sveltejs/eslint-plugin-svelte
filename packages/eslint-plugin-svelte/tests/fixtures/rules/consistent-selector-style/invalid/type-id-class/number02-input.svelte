<script>
	export let index = 1;
</script>

<!-- The number that is added is not known: `n-2` -->
<u class={`n-${index + 1}`}>1</u>

<style>
	.n-2 { color: gray; }
	.n-11 { color: gray; }
</style>

<script>
	let { a } = $props();
</script>

<b id="item-{`s${a}`}">1</b>
<b>2</b>

<style>
	#item-small {
		color: red;
	}
</style>

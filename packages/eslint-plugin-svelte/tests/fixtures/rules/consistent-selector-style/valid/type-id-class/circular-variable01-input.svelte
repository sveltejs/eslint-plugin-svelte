<script>
	const a = `x-${b}`;
	const b = `y-${a}`;
</script>

<b class={a}>1</b>
<b>2</b>
<b class={a}>3</b>

<style>
	.x-y-x-foo {
		color: red;
	}
</style>

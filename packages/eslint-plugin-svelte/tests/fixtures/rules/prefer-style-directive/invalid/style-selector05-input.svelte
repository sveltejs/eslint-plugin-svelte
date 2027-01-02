<script>
	export let style = 'primary';
	const classes = { primary: 'highlight' };
</script>

<style>
	.highlight {
		color: red;
	}
</style>

<div class={classes[style]} style="padding: 8px">Hi</div>

<script>
	let { active } = $props();
	function modifiers() {
		return active ? ' active' : '';
	}
	const classes = $derived(`btn${modifiers()}`);
</script>

<!-- The button may have the class "active" too. -->
<button class={classes}>OK</button>
<span class="active">Active</span>

<style>
	.active {
		color: red;
	}
</style>

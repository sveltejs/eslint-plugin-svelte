<script>
	let { active } = $props();
	function modifiers() {
		return active ? ' icon' : '';
	}
</script>

<!-- The span may have the class "btn" too. -->
<button class="btn">OK</button>
<span class="btn{modifiers() + '-large'}">Test</span>

<style>
	.btn {
		color: red;
	}
</style>

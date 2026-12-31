<script>
	let { active } = $props();
	const icon = ' icon';
</script>

<!-- The span may have the class "btn" too. -->
<button class="btn">OK</button>
<span class="btn{(active ? ' icon' : '') + '-large'}">Test</span>
<span class="btn{(active ? icon : '') + '-large'}">Test</span>
<span class="btn{(active || ' icon') + '-large'}">Test</span>

<style>
	.btn {
		color: red;
	}
</style>

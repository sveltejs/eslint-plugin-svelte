<script>
	let { size } = $props();
</script>

<!-- The second button may not have the class. -->
<button class="btn-size-sm">Small</button>
<button class="btn-{`size-${size}`}">Other</button>

<style>
	.btn-size-sm {
		color: red;
	}
</style>

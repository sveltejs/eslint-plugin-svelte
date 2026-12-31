<script>
	export let active;
</script>

<!-- The class is "btnnull" when it is not active. -->
<button class="btn{active ? ' active' : null}">OK</button>

<style>
	.btn {
		color: red;
	}
</style>

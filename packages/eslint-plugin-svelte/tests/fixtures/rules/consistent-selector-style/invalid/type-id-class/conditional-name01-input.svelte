<script>
	let { active } = $props();
</script>

<button class={`btn${active ? ' active' : ''}`}>OK</button>
<i class={`tag ${active ? 'active' : 'inactive'}`}>Tag</i>
<b class="text {active && 'selected'} {active ? 'x' : undefined}">Text</b>
<h1 class="title">Title</h1>

<style>
	.title {
		color: red;
	}

	.btn {
		color: red;
	}
</style>

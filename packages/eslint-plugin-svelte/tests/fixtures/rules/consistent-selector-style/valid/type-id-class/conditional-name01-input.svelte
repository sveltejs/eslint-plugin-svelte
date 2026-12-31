<script>
	let { active } = $props();
</script>

<b class="btn{active ? ' on' : ''}" id={active ? 'first' : 'second'}>1</b>
<b class="tag {active && 'selected'}">2</b>

<style>
	.on {
		color: red;
	}

	.selected {
		color: red;
	}

	#first {
		color: red;
	}
</style>

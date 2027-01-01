<script>
	let { active } = $props();
</script>

<button class="btn{active ? ' active' : null}">1</button>
<button class="btn{active ? ' active' : undefined}">2</button>
<button class="btn{(active ? ' active' : null) && ' on'}">3</button>

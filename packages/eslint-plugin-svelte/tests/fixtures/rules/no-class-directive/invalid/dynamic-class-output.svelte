<script>
	let { active, klass, size } = $props();
</script>

<div class={klass} class:active>a</div>
<div class="card {klass}" class:active>a</div>
<div class="card size-{size ? 1 : 2}" class:active>a</div>
<div class={['a', klass]} class:active>a</div>

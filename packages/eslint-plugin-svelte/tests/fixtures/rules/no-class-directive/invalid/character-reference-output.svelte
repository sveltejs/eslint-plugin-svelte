<script>
	let { active, klass } = $props();
</script>

<div class={['flex [&>svg]:size-4', { active }]}>a</div>
<div class={['a&b <c a d', { active }]}>a</div>
<div class="[&_p]:mt-4 {klass}" class:active>a</div>

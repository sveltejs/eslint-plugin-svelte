<script>
	let { active, klass } = $props();
</script>

<div class="flex [&>svg]:size-4" class:active>a</div>
<div class="a&amp;b &lt;c a&nbsp;d" class:active>a</div>
<div class="[&_p]:mt-4 {klass}" class:active>a</div>

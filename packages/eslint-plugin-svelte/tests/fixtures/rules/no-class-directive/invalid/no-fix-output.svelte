<script>
	let { active, rest } = $props();
</script>

<div class="active card" class:active>a</div>
<div {...rest} class:active>a</div>
<div class:active={/* comment */ active}>a</div>
<div class="a&amp;b" class:active>a</div>

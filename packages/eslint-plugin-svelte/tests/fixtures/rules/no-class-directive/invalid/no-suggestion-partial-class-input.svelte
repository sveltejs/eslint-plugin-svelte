<script>
	let { active, extra = 'large' } = $props();
</script>

<div class="active {extra}" class:active>Demo</div>
<div class="{extra} active" class:active>Demo</div>
<div class="active-{extra}" class:active>This has a suggestion</div>

<script>
	let { active, rest } = $props();
</script>

<div class="active card" class:active>a</div>
<div {...rest} class:active>a</div>
<div class:active={/* comment */ active}>a</div>
<div class:active={/* comment */ (active)}>a</div>
<div class:active={(active /* comment */)}>a</div>
<div class={/* comment */ (rest)} class:active>a</div>
<div class="a\b" class:active>a</div>
<div class="a'b" class:active>a</div>

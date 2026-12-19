<script>
	let { active, enabled, a, b } = $props();
</script>

<div class:active>a</div>
<div class:active={active} class:disabled={!enabled} id="a">a</div>
<div class="card  big" class:active class:is-disabled={!enabled}>a</div>
<div class:active class="card" class:b={(a, b)}>a</div>
<div class="" class:active>a</div>
<div class:active="{a}">a</div>
<svelte:element this="div" class='card' class:active />
<div
	class="card"
	class:active
	class:disabled={!enabled}
>a</div>

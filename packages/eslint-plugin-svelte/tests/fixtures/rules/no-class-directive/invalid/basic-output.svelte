<script>
	let { active, enabled, a, b } = $props();
</script>

<div class={{ active }}>a</div>
<div class={{ active, disabled: !enabled }} id="a">a</div>
<div class={['card big', { active, 'is-disabled': !enabled }]}>a</div>
<div class={['card', { active, b: (a, b) }]}>a</div>
<div class={{ active }}>a</div>
<div class={{ active: a }}>a</div>
<svelte:element this="div" class={['card', { active }]} />
<div
	class={['card', { active, disabled: !enabled }]}
>a</div>

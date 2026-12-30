<script>
	const base = 'btn rounded';
	let { rounded, size, extra = 'large' } = $props();
</script>

<button class={['btn rounded', extra]} class:rounded>No suggestion</button>
<button class={base} class:rounded>No suggestion</button>
<button class={size && ['btn', { rounded: size }]} class:rounded>No suggestion</button>
<button class="btn {size ? 'rounded' : extra}" class:rounded>No suggestion</button>
<button class={`rounded ${extra}`} class:rounded>No suggestion</button>
<button class={['btn', size === 'rounded' && extra]} class:rounded>Suggestion</button>
<button class={['btn', extra]} class:rounded>Suggestion</button>

<script>
	let { class: klass = 'btn rounded', other = 'btn', rounded, size, nested: { deep = ['rounded'] } = {} } = $props();
	const { list, active: highlight } = { list: ['btn', 'rounded'], active: 'highlight' };
	const [first, second] = ['btn', 'rounded'];
	const theme = { button: 'btn', rounded: 'highlight', group: { box: ['btn', { rounded: size }], text: 'text' } };
	const sizes = { rounded: 'btn-small', large: 'btn-large' };
	const variants = { a: 'btn rounded', b: 'btn' };
	const loop = { a: 1, get b() { return loop.b; } };
</script>

<button class={klass} class:rounded>No suggestion</button>
<button class={deep} class:rounded>No suggestion</button>
<button class={list} class:rounded>No suggestion</button>
<button class={second} class:rounded>No suggestion</button>
<button class={theme.group.box} class:rounded>No suggestion</button>
<button class={variants[size]} class:rounded>No suggestion</button>
<button class={other} class:rounded>Suggestion</button>
<button class={highlight} class:rounded>Suggestion</button>
<button class={first} class:rounded>Suggestion</button>
<button class={theme.button} class:rounded>Suggestion</button>
<button class={theme.group.text} class:rounded>Suggestion</button>
<button class={sizes[size]} class:rounded>Suggestion</button>
<button class={loop.b} class:rounded>Suggestion</button>
<button class={size.await} class:rounded>Suggestion</button>

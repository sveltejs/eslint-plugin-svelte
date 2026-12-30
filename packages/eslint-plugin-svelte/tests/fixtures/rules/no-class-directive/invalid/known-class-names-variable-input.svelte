<script>
	let { rounded, size, extra } = $props();
	const list = ['btn', 'rounded'];
	const object = { btn: true, rounded: size };
	const partial = ['btn', size && 'rounded', extra];
	const nested = [list, extra];
	const derived = $derived(['btn', { rounded: size }]);
	const other = ['btn', 'large'];
	const theme = { list: ['btn', 'rounded'] };
	let self = () => self;
</script>

<button class={list} class:rounded>No suggestion</button>
<button class={object} class:rounded>No suggestion</button>
<button class={partial} class:rounded>No suggestion</button>
<button class={nested} class:rounded>No suggestion</button>
<button class={derived} class:rounded>No suggestion</button>
<button class={theme.list} class:rounded>No suggestion</button>
<button class={other} class:rounded>Suggestion</button>
<button class={self} class:rounded>Suggestion</button>

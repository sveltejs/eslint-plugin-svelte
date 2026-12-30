<script>
	let { defaults, rounded } = $props();
	const { button } = { ...defaults, button: 'btn rounded' };
	const { late } = { late: 'btn rounded', ...defaults };
	const [first, , third] = ['btn rounded', ...defaults, 'btn rounded'];
	const theme = { button: 'rounded', ...defaults };
</script>

<button class={button} class:rounded>No suggestion</button>
<button class={first} class:rounded>No suggestion</button>
<button class={theme.button} class:rounded>No suggestion</button>
<button class={late} class:rounded>Suggestion</button>
<button class={third} class:rounded>Suggestion</button>

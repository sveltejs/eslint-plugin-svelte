<script>
	const config = { handlers: { save: () => {}, cancel: () => {} }, list: [() => {}] };
	const { handlers } = config;
	const { save, ...cancel } = handlers;
	const {
		list: [first, ...others],
		handlers: { ...nested }
	} = config;
	const [...{ length }] = [1];
	const { ...props } = $props();
	const alias = cancel;
	let { ...changing } = config;
</script>

<button onclick={save}>Save</button>
<button onclick={cancel}>Cancel</button>
<button onclick={first}>First</button>
<button onclick={others}>Others</button>
<button onclick={nested}>Nested</button>
<button onclick={length}>Length</button>
<button onclick={props}>Props</button>
<button onclick={alias}>Alias</button>
<button onclick={changing}>Changing</button>

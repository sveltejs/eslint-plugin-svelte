<script>
	import { onMount } from 'svelte';
	const attrs = { type: 'button' };
	let actions;
	onMount(() => {
		actions = { click: () => console.log('yes') };
	});
	const handler = () => {};
</script>

<button {...attrs} on:click={actions.click}>lookup</button>
<button {...attrs} on:click={handler}>function</button>
<button {...attrs} on:click>forward</button>
<button on:click={actions.click}>no spread</button>

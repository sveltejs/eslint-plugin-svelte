<script>
	import { onMount, mount } from 'svelte';
	import App from './App.svelte';

	let target;
	onMount(() => {
		mount(App, { target, intro: true });
	});
</script>

<div bind:this={target}></div>

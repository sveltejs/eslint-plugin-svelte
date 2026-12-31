<script>
	import { onMount } from 'svelte';
	import App from './App.svelte';

	let target;
	onMount(() => {
		new App({ target, intro: true });
	});
</script>

<div bind:this={target}></div>

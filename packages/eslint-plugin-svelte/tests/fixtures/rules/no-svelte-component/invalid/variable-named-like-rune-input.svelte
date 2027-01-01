<script>
	import { derived } from 'svelte/store';
	const props = $props();
	let state = $state(null);
	const View = $state(props.X);
	const Derived = $derived(props.X);
</script>

<svelte:component this={View} />
<svelte:component this={Derived} />
<svelte:component this={props.X} />

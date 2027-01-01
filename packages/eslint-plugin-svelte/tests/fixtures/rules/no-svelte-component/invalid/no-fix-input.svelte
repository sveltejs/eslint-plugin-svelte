<script>
	import A from './A.svelte';
	let { lower, cond, map } = $props();
	const Plain = cond ? A : null;
</script>

<svelte:component this={lower} />
<svelte:component this={cond ? A : null} />
<svelte:component this={Plain} />
<svelte:component this={map['a']} />
<svelte:component this={map?.a} />

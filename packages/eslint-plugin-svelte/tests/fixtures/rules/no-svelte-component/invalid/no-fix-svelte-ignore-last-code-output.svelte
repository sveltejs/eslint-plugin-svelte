<svelte:options runes />

<script>
	import Child from "./Child.svelte";
	const { a } = $props();
</script>

<!--svelte-ignore attribute_quoted, svelte_component_deprecated-->
<svelte:component this={Child} {a} />

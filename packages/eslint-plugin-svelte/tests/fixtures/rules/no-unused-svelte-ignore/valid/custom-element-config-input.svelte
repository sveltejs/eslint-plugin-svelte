<script>
	// svelte-ignore custom_element_props_identifier
	const { as, ...props } = $props();
</script>

<p {...props}>{as}</p>

<script>
	let { n } = $props();
	const prefix = 'field';
	const field = 'name';
</script>

<!-- The suffix is known even when the expression ends with an unknown value. -->
<input id="field-item-1" />
<input id="field-{`item-${n}`}-extra" />

<!-- All expressions in a name are matched together. -->
<input id="field-email" />
<input id="{prefix}-{field}" />

<style>
	#field-item-1 {
		color: red;
	}

	#field-email {
		color: red;
	}
</style>

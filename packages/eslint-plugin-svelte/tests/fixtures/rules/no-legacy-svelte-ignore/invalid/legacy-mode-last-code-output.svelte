<script>
	export let src;

	function update() {
		// svelte-ignore reactive_declaration_invalid_placement, export_let_unused
		$: doubled = src;
	}

	// svelte-ignore (kept for the public API) export_let_unused
	export let unused;
</script>

<!-- svelte-ignore a11y_autofocus a11y_missing_attribute-->
<img {src} autofocus />

<button on:click={update}>Update</button>

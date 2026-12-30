<script>
	export let src;

	function update() {
		// svelte-ignore non-top-level-reactive-declaration, unused-export-let
		$: doubled = src;
	}

	// svelte-ignore (kept for the public API) unused-export-let
	export let unused;
</script>

<!-- svelte-ignore a11y-autofocus a11y-missing-attribute-->
<img {src} autofocus />

<button on:click={update}>Update</button>

<div style="--accent: red">Tag</div>

<style>
	/* A comment in the selector: no fix */
	div[/* a */ style*='--accent'] {
		color: var(--accent);
	}
</style>

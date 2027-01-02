<div style="--accent: red">Tag</div>

<!-- Svelte before 5.34.6 removes this rule if there is no `style` attribute: no fix -->
<style>
	div[style*='--accent'] {
		color: var(--accent);
	}
</style>

<div style="--accent: red">Tag</div>

<style>
	/* A selector in an at-rule: no fix */
	@scope ([style*='--accent']) {
		p {
			color: red;
		}
	}
</style>

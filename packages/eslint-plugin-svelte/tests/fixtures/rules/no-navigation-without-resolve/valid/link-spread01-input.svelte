<script>
	let { rest } = $props();
	const override = { href: 'https://svelte.dev' };
	const external = { rel: 'external' };
</script>

<a href="/docs" {...override} rel="noopener">Known href</a>
<a href="/other-app" {...external}>Known rel</a>
<a href="/docs" {...rest} rel="noopener">Unknown</a>

<script>
	let { rest } = $props();
	const attrs = { class: 'menu' };
	const internal = { href: '/docs' };
</script>

<a {...attrs} href="/docs">Before</a>
<a href="/docs" {...attrs}>After</a>
<a {...rest} href="/docs" rel="noopener">All are set after it</a>
<a href="https://svelte.dev" {...internal}>Known href</a>

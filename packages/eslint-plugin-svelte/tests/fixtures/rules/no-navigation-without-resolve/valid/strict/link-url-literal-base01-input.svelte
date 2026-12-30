<script>
	const one = new URL('https://svelte.dev/blog');
	const two = new URL('/blog', 'https://svelte.dev');
	const three = new URL('blog', 'https://svelte.dev/docs/');
	const base = 'https://svelte.dev';
	let { id } = $props();
</script>

<a href={one.href}>One</a>
<a href={two.href}>Two</a>
<a href={two.toString()}>Two</a>
<a href={two}>Two</a>
<a href={three}>Three</a>
<a href={new URL('/blog/' + id, base)}>Four</a>

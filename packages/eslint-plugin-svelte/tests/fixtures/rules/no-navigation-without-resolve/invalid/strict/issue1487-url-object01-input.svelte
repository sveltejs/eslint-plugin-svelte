<script>
	const site = new URL('https://svelte.dev');
</script>

<a href={new URL('https://svelte.dev')}>Site</a>
<a href={new URL('/blog', 'https://svelte.dev')}>Blog</a>
<a href={new URL('/blog', site).href}>Blog</a>
<a href={site.toString()}>Site</a>

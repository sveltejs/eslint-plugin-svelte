<script>
	let { slug } = $props();
</script>

<!-- No suggestion: `resolve()` would keep the whitespace that browsers remove. -->
<!-- prettier-ignore -->
<a href="/about ">About</a>
<!-- prettier-ignore -->
<a href="/blog/{slug}/edit ">Edit</a>
<!-- prettier-ignore -->
<a href="/about
">About</a>
<a href="/my page">Page</a>

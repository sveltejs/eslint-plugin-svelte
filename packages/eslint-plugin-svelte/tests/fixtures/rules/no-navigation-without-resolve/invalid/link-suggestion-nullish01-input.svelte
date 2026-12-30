<script>
	import { resolve } from '$app/paths';

	let { data } = $props();
	const page = 2;
</script>

<a href="/search?q={data.q}">Search</a>
<a href="/blog/{data.slug}">Post</a>
<a href="/search?q={data.q || data.query}&page={page}">Search</a>
<a href="/search?q={`${data.q}`}">Search</a>
<a href={`/search?q=${data.q}`}>Search</a>
<a href="/search?q={data.a ? data.b : data.c}">Search</a>

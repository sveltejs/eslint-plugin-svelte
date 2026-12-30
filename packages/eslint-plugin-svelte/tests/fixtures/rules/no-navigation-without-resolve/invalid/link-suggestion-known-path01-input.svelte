<script>
	const suffix = '/';
	const slug = '[slug]';
	const group = '(intro)';
	const empty = '/docs/';
	const page = 'intro';
	const query = '/?next=/a/';
</script>

<a href="/docs{suffix}">Docs</a>
<a href="/docs/{slug}">Docs</a>
<a href="/docs/{group}/a">Docs</a>
<a href="/a{suffix}{suffix}b">Docs</a>
<a href={empty}>Docs</a>
<a href="/docs/{page}">Docs</a>
<a href="/docs?next={suffix}">Docs</a>
<a href="/docs{query}">Docs</a>

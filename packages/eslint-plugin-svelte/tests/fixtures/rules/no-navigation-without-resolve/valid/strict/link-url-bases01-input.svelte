<script>
	import { page } from '$app/state';
	import { resolve } from '$app/paths';
	const docs = new URL(resolve('/home'), page.url);
	const intro = new URL('#intro', docs);
	const url = docs;
	url.searchParams.set('view', 'full');
	url.hash = 'top';
</script>

<a href={intro}>Intro</a>
<a href={new URL('?a=1', docs)}>Intro</a>
<a href={new URL('', docs)}>Intro</a>
<a href={intro.pathname}>Intro</a>
<a href={docs}>Docs</a>
<a href={url}>Docs</a>
<a href={url.href}>Docs</a>

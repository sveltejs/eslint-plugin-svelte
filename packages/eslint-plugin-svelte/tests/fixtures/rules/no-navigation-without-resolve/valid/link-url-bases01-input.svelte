<script>
	import { page } from '$app/state';

	let { path } = $props();
	const target = new URL('/docs', page.url);
	const url = target;
	url.pathname = path;
</script>

<a href={target}>Docs</a>
<a href={url}>Docs</a>
<a href={new URL('#intro', url)}>Docs</a>
<a href={new URL('#intro', page.url)}>Docs</a>

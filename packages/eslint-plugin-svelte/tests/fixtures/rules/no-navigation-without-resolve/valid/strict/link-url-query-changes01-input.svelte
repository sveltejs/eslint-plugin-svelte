<script>
	import { page } from '$app/state';
	import { resolve } from '$app/paths';

	const url = new URL(resolve('/search'), page.url);
	url.searchParams.set('q', 'kit');
	url.hash = 'top';
</script>

<a href={url}>Search</a>
<a href={url.href + '#top'}>Search</a>
<a href={url.pathname + '?q=kit'}>Search</a>

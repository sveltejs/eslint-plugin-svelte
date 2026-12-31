<script>
	import { page } from '$app/state';
	import { resolve } from '$app/paths';

	const url = new URL('https://example.com/search?q=kit#top');
	const own = new URL('/search?q=kit', page.url);
</script>

<a href={resolve('/search') + url.search + '&page=2'}>Next</a>
<a href={resolve('/search') + own.search + '&page=2'}>Next</a>
<a href={resolve('/search') + url.hash + '-2'}>Next</a>

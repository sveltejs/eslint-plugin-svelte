<script>
	import { page } from '$app/state';
	import { resolve } from '$app/paths';

	const read = new URL(resolve('/search'), page.url);
	read.searchParams.get('q');
	const text = new URL('/search?q=kit', page.url);
	text.search = '';
</script>

<a href={read.href + '&page=2'}>Next</a>
<a href={text.href + '/edit'}>Edit</a>
<a href={text}>Search</a>

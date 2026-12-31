<script>
	import { resolve } from '$app/paths';

	const empty = new URL('https://example.com/search');
	const changed = new URL('https://example.com/search?q=kit');
	changed.search = '';
</script>

<a href={resolve('/search') + empty.search + '&page=2'}>Next</a>
<a href={resolve('/search') + changed.search + '&page=2'}>Next</a>

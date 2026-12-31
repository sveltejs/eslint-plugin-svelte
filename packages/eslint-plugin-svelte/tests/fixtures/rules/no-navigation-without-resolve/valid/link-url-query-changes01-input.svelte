<script>
	import { page } from '$app/state';
	import { resolve } from '$app/paths';

	const set = new URL(resolve('/search'), page.url);
	set.searchParams.set('q', 'svelte');
	const params = new URL(resolve('/search'), page.url);
	const { searchParams } = params;
	searchParams.set('q', 'svelte');
	const search = new URL(resolve('/search'), page.url);
	search.search = '?q=svelte';
	const target = new URL(resolve('/search'), page.url);
	const alias = target;
	alias.searchParams.append('q', 'svelte');
</script>

<a href={set.href + '&page=2'}>Next</a>
<a href={params.href + '&page=2'}>Next</a>
<a href={search.toString() + '&page=2'}>Next</a>
<a href={target.href + '&page=2'}>Next</a>
<a href={alias.href + '&page=2'}>Next</a>

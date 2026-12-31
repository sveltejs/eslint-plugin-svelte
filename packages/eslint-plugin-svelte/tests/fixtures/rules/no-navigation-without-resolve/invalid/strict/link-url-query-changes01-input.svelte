<script>
	import { page } from '$app/state';
	import { resolve } from '$app/paths';

	const cleared = new URL(resolve('/search?q=kit'), page.url);
	cleared.search = '';
</script>

<a href={cleared.href + '/edit'}>Edit</a>

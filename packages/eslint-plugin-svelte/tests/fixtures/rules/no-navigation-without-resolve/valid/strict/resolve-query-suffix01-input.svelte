<script>
	import { resolve } from '$app/paths';

	let { q } = $props();
	const search = '/search?q=kit';
</script>

<a href={resolve('/search?q=kit') + '&page=2'}>Next</a>
<a href={resolve(search) + '&page=2'}>Next</a>
<a href="{resolve('/search?q=')}{q}">Next</a>
<a href="{resolve('/docs#')}{q}">Next</a>
<a href={resolve('/search') + '?q=kit&page=2'}>Same destination</a>

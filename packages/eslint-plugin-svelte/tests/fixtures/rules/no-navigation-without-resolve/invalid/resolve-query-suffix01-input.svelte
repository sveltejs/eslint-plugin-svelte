<script>
	import { resolve } from '$app/paths';

	let { q, ok } = $props();
</script>

<a href={resolve('/search') + '&page=2'}>Next</a>
<a href={resolve(ok ? '/search?q=kit' : '/search') + '&page=2'}>Next</a>
<a href={resolve(q) + '/page'}>Next</a>

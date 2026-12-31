<script>
	import { page } from '$app/state';
</script>

<a href={new URL('intro', new URL('/docs/', page.url))}>Intro</a>
<a href={new URL('?a=1', page.url.origin)}>Home</a>

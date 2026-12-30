<script>
	import { goto } from '$app/navigation';
	import { page } from '$app/state';

	const origin = page.url.origin;
	goto(new URL('/help', page.url.origin));
	goto(new URL('/help', origin).href);
</script>

<a href={new URL('/help', page.url.origin)}>Help</a>
<a href={new URL('/help', page.url.origin).toString()}>Help</a>

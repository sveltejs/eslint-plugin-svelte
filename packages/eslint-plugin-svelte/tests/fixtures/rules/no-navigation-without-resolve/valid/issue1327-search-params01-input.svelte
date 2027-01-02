<script>
	import { goto } from '$app/navigation';
	import { resolve } from '$app/paths';
	import { page } from '$app/state';

	const params = new URLSearchParams(page.url.search);
	const query = params.size ? '?' + params : '';

	goto('?' + params);
	goto(query);
	goto(resolve('/') + query);
	goto(`${resolve('/')}?${params}`);
	goto(resolve('/search?q=a') + '&page=2');
</script>

<a
	href={resolve('/') + `?redirect=${encodeURIComponent(`${page.url.pathname}${page.url.search}`)}`}
>
	Sign In
</a>

<script>
	import { resolve } from '$app/paths';

	const links = [{ href: resolve('/docs') }];
	const first = links[0] ?? { href: '/fallback' };
	const second = links[0] || { href: '/fallback' };
</script>

<a href={first.href}>Not used with ??</a>
<a href={second.href}>Not used with ||</a>
<a href={resolve?.('/docs') ?? '/docs'}>Not used after a call</a>

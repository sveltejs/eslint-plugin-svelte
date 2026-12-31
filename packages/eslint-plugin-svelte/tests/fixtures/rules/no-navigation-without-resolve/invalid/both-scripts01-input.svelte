<script context="module" lang="ts">
	import { goto } from '$app/navigation';

	const href = '/home';
	const links = [{ href: '/home' }];
	const other = '/home';
	export function go() {
		goto(href);
		goto(links[0].href);
	}
</script>

<script lang="ts">
	let href = '/home';
	const links = { about: '/home' };
</script>

<a {href}>Home</a>
<a href={links.about}>Home</a>
<a href={other}>Home</a>

<script context="module" lang="ts">
	import { resolve } from '$app/paths';
	import { goto } from '$app/navigation';

	const href = resolve('/home');
	const links = [{ href: resolve('/home') }];
	const other = resolve('/home');
	export function go() {
		goto(href);
		goto(links[0].href);
	}
</script>

<script lang="ts">
	let href = resolve('/home');
	const links = { about: resolve('/home') };
</script>

<a {href}>Home</a>
<a href={links.about}>Home</a>
<a href={other}>Home</a>

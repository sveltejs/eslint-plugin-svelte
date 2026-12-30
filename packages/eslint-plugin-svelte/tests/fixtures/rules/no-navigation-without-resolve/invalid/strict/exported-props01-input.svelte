<script>
	import { resolve } from '$app/paths';

	export let href = resolve('/home');
	let other = resolve('/home');
	export { other };
	let links = { home: resolve('/home') };
	export { links };
</script>

<a {href}>Home</a>
<a href={other}>Home</a>
<a href={links.home}>Home</a>

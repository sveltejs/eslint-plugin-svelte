<script context="module">
	import { resolve } from '$app/paths';

	export let home = resolve('/home');
	export let links = { home: resolve('/home') };
	let about = resolve('/home');
	export { about };
</script>

<a href={home}>Home</a>
<a href={links.home}>Home</a>
<a href={about}>Home</a>
<a href={resolve('/')}>Home</a>

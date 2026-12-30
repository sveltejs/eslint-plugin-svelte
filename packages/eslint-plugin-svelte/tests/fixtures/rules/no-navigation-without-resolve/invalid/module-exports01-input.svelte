<script context="module">
	import { resolve } from '$app/paths';

	export let home = '/home';
	export let links = { home: '/home' };
	let about = '/home';
	export { about };
</script>

<a href={home}>Home</a>
<a href={links.home}>Home</a>
<a href={about}>Home</a>
<a href={resolve('/')}>Home</a>

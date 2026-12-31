<script context="module">
	import { resolve } from '$app/paths';
	import * as paths from '$app/paths';

	export let urls = paths;
	export let { asset } = paths;
	let route = resolve;
	export { route };
</script>

<a href={urls.resolve('/')}>Home</a>
<a href={asset('/guide.pdf')}>Guide</a>
<a href={route('/')}>Home</a>

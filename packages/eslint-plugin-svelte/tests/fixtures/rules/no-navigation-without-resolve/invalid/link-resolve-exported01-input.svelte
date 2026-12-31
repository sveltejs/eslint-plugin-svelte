<script context="module">
	import { resolve } from '$app/paths';
	import * as paths from '$app/paths';

	export let route = resolve;
	route = (path) => path;
</script>

<script>
	export let prop = resolve;
	let renamed = paths;
	export { renamed as ns };
	export let { asset } = paths;
</script>

<a href={route('/')}>Home</a>
<a href={prop('/')}>Home</a>
<a href={renamed.resolve('/')}>Home</a>
<a href={asset('/guide.pdf')}>Guide</a>

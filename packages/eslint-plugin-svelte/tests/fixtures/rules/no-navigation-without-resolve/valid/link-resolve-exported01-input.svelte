<script context="module">
	import { goto } from '$app/navigation';
	import { resolve, asset as file } from '$app/paths';
	import * as paths from '$app/paths';
	export { resolve, file as download };
	export { paths };

	export const route = resolve;
	export const ns = paths;
	export const { asset } = paths;
	const local = paths.resolve;
	export { local as renamed };
</script>

<script>
	export const instanceRoute = resolve;

	goto(instanceRoute('/'));
	goto(local('/'));
</script>

<a href={resolve('/')}>Home</a>
<a href={file('/guide.pdf')}>Guide</a>
<a href={paths.resolve('/')}>Home</a>
<a href={route('/')}>Home</a>
<a href={ns.resolve('/')}>Home</a>
<a href={asset('/guide.pdf')}>Guide</a>

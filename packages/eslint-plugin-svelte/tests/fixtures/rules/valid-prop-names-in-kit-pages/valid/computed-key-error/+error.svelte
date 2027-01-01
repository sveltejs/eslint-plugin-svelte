<script>
	import { page } from '$app/state';
	const defaults = { 404: { message: 'Not found' } };
	export let { [page.status]: error } = defaults;
</script>

<h1>{error.message}</h1>

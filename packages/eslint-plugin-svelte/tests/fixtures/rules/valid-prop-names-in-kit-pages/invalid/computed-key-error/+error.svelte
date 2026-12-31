<script>
	import { page } from '$app/state';
	const defaults = { 404: { message: 'Not found' } };
	export let { [page.status]: errors } = defaults;
</script>

<h1>{errors.message}</h1>

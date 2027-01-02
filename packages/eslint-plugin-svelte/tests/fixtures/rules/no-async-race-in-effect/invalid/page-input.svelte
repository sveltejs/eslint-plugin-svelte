<script>
	import { page } from '$app/state';

	let data = $state();

	$effect(() => {
		load(page.params.id).then((result) => {
			data = result;
		});
	});
</script>

{data}

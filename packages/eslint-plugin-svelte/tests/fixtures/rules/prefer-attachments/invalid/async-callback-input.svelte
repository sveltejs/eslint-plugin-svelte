<script>
	import { enhance } from '$app/forms';
	let pending = $state(false);
</script>

<form
	method="POST"
	use:enhance={() => {
		pending = true;
		return async ({ update }) => {
			await update();
			pending = false;
		};
	}}
>
	<button disabled={pending}>Save</button>
</form>

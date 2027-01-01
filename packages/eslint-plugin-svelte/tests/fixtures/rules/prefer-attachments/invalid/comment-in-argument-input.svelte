<script>
	import { enhance } from '$app/forms';

	let pending = $state(false);
</script>

<form
	use:enhance={() => {
		pending = true;
		// Keep the values.
		return ({ update }) => update({ reset: false });
	}}
>
	<button disabled={pending}>Save</button>
</form>

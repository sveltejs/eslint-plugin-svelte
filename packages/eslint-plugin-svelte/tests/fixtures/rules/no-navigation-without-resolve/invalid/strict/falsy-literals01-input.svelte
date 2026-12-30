<script>
	import { goto } from '$app/navigation';

	let count = $state(0);

	// The number is a part of a path here.
	goto(`${count}` || '/unreachable');
	goto(count + '/edit');
</script>

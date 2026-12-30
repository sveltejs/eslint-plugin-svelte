<script>
	import { goto } from '$app/navigation';
	import { resolve } from '$app/paths';

	let isAdmin = $state(false);
	let count = $state(0);
	let big = $state(0n);

	goto(isAdmin || '/home');
	goto(count || '/home');
	goto(big || '/home');
	goto(isAdmin && '/home');
</script>

<a href={(isAdmin && resolve('/admin')) || '/home'}>Link</a>

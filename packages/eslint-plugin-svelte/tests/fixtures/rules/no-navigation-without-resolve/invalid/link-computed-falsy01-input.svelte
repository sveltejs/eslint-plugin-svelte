<script>
	import { resolve } from '$app/paths';

	let { names } = $props();
	const isEditor = $derived(names.length > 0);
	const roles = [];
	const isAdmin = $derived(roles.length > 0);
	let isGuest = $state(1 > 2);
	const count = $derived(1 - 1);
</script>

<a href={(isAdmin && resolve('/admin')) || '/login'}>Home</a>
<a href={(isGuest && resolve('/admin')) || '/login'}>Home</a>
<a href={(!isAdmin && resolve('/admin')) || '/login'}>Home</a>
<a href={(count && resolve('/admin')) || '/login'}>Home</a>
<a href={(isEditor && resolve('/admin')) || '/login'}>Home</a>

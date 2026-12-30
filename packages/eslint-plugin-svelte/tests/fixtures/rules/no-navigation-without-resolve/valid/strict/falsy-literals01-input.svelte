<script>
	import { goto } from '$app/navigation';
	import { resolve } from '$app/paths';

	let isAdmin = $state(false);
	let count = $state(0);
	let page = $state(1);
	const off = false;

	goto(count || resolve('/'));
	goto(isAdmin || resolve('/'));
	goto(`${resolve('/')}?count=${count}`);
	goto(`?count=${count || page}`);
</script>

<a href={isAdmin && resolve('/admin')}>Link</a>
<a href={off && resolve('/admin')}>Link</a>
<a href={(isAdmin && resolve('/admin')) || resolve('/')}>Link</a>

<script>
	import { resolve } from '$app/paths';

	const HOME = 'home';
	const raw = { [HOME]: '/home' };
	const resolved = { [HOME]: resolve('/home') };
</script>

<a href={raw[HOME]}>Raw</a>
<a href={resolved[HOME]}>Resolved</a>

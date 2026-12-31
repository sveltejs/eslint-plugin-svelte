<script>
	import { resolve } from '$app/paths';

	const HOME = 'home';
	const paths = { [HOME]: resolve('/home') };
	const { [HOME]: home } = paths;
</script>

<a href={paths[HOME]}>Home</a>
<a href={paths.home}>Home</a>
<a href={home}>Home</a>

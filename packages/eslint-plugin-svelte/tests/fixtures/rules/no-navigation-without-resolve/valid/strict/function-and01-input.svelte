<script>
	import { asset, resolve } from '$app/paths';

	let { file } = $props();
	const link = (file && asset) || resolve;
	let late = null;
	late = resolve;
</script>

<a href={link('/help')}>Help</a>
<a href={late('/help')}>Help</a>

<script>
	import { resolve } from '$app/paths';

	let { rel, key, link, ...attrs } = $props();
	const { href, rel: linkRel, ...changed } = $derived(link);
	const { [key]: value, ...others } = $derived(link);
	changed.href = '/raw';
</script>

<a href={resolve('/test')} {...attrs}>Can have href</a>
<a href={resolve('/test')} {...changed}>Changed</a>
<a href={resolve('/test')} {...others}>Unknown key</a>

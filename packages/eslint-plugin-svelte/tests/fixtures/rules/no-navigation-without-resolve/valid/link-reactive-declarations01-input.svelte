<script>
	import { build } from './build.js';

	export let data;
	$: href = build('/home');
	$: ({ url } = data);
	$: links = [{ href: '/home' }];
	$: links[0].href = data.href;
</script>

<a {href}>Item</a>
<a href={url}>Item</a>
<a href={links[0].href}>Item</a>

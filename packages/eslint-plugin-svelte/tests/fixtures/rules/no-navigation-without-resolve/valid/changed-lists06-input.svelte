<script>
	import { change, key, other } from './change.js';

	const links = { first: { href: '/home' }, second: { href: '/a' } };
	links[key].href = 'https://svelte.dev';

	const passed = { first: { href: '/home' } };
	change(passed[key]);

	const defaults = [{ href: '/home' }];
	const { [key]: item = defaults[0] } = { first: 'text' };
	item.href = 'https://svelte.dev';
</script>

<a href={links.first.href}>Changed</a>
<a href={passed.first.href}>Changed</a>
<a href={defaults[0].href}>Changed</a>
{other}

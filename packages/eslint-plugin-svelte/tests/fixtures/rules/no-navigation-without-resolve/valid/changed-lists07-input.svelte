<script>
	import { act, key, other } from './change.js';

	const links = [{ href: '/home' }];
	({ [key]: links[0].href } = other);

	const items = [{ href: '/home' }];
	({ href: items[0].href } = other);

	const parts = [{ href: '/home', options: {} }];
</script>

<a href={links[0].href}>Changed</a>
<a href={items[0].href}>Changed</a>
{#each parts as part}
	<a href={part.href} use:act={part.options}>Passed on</a>
{/each}

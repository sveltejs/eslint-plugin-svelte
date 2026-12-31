<script>
	import { change, other } from './change.js';

	const links = [{ href: '/home' }, { href: '/a' }];
	const { link = links[0] } = other;
	link.href = 'https://svelte.dev';

	const parameters = [{ href: '/home' }, { href: '/a' }];
	function update(item = parameters[0]) {
		item.href = 'https://svelte.dev';
	}
	update();

	const items = [{ href: '/home' }, { href: '/a' }];
	const results = [{ href: '/home' }, { href: '/a' }];
	const { result = results } = { result: change() };
	result[0].href = 'https://svelte.dev';
</script>

{#each links as { href } (href)}
	<a {href}>Default value of an unknown object</a>
{/each}
{#each parameters as { href } (href)}
	<a {href}>Default value of a parameter</a>
{/each}
{#each other as { list = items }}
	{change(list)}
{/each}
{#each items as { href } (href)}
	<a {href}>Default value of an unknown item</a>
{/each}
{#each results as { href } (href)}
	<a {href}>Default value of an unknown result</a>
{/each}

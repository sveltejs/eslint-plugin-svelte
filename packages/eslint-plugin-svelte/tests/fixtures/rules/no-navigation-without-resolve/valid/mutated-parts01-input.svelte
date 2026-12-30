<script>
	import { goto } from '$app/navigation';
	import { page } from '$app/state';

	// The objects may be changed, so their values are not known.
	const { item } = { item: { href: '/home' } };
	addBase(item);
	const [entry] = [{ href: '/home' }];
	addBase(entry);
	const links = { nested: { href: '/home' } };
	for (const link of Object.values(links)) addBase(link);
	const nav = [{ child: { href: '/home' } }];
	const { url } = { url: new URL('/home', page.url) };
	url.pathname = '/base/home';
	const url2 = new URL('/home', page.url);
	const url3 = url2;
	url3.pathname = '/base/home';
	const url4 = new URL('/home', page.url);
	addBase(url4);

	goto(url);
	goto(url2);
	goto(url4);
</script>

<a href={item.href}>Home</a>
<a href={entry.href}>Home</a>
<a href={links.nested.href}>Home</a>
{#each nav as { child }}
	<a href={child.href}>{addBase(child)}</a>
{/each}

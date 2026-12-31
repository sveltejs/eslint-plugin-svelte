<script>
	import { goto } from '$app/navigation';
	import { resolve } from '$app/paths';
	const links = [{ href: resolve('/home'), label: 'home', next: { href: resolve('/home') } }];
	const paths = [resolve('/home')];
	const routes = Object.freeze({ home: resolve('/home'), about: resolve('/home') });

	function open(label) {
		links.forEach((link) => goto(link.href));
		links.forEach(({ href }) => goto(href));
		links
			.filter((link) => link.href)
			.forEach((link, index) => goto(link.href, { state: { index } }));
		for (const link of links) goto(link.href);
		for (const { next } of links) goto(next.href);
		goto(links.find((link) => link.label === label)?.href ?? '');
		goto(links.findLast((link) => link.label === label)?.next.href ?? '');
		goto(links.at(-1).href);
		goto(paths.at(0) ?? '');
		goto(routes.home);
		for (const path of Object.values(routes)) goto(path);
	}
</script>

<button onclick={() => open('home')}>Go</button>

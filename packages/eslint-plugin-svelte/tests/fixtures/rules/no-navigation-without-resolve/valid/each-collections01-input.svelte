<script>
	import { change } from './change.js';

	const given = [{ href: '/home', nested: { a: 1 } }];
	given.forEach((link) => change(link));
	const mapped = [{ href: '/home' }];
	mapped.map((link) => {
		link.href = change();
	});
	const found = [{ href: '/home' }];
	const first = found.find((link) => link.href);
	first.href = change();
	const filtered = [{ href: '/home' }];
	change(filtered.filter((link) => link.href));
	const callback = [{ href: '/home' }];
	callback.forEach(change);
</script>

<a href={given[0].href}>Go</a>
<a href={mapped[0].href}>Go</a>
<a href={found[0].href}>Go</a>
<a href={filtered[0].href}>Go</a>
<a href={callback[0].href}>Go</a>

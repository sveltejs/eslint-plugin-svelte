<script>
	import { change } from './change.js';

	const looped = [{ href: '/home' }];
	for (const link of looped) change(link);
	const assigned = [{ href: '/home' }];
	for (const link of assigned) link.href = change();
	const last = [{ href: '/home' }];
	last.at(-1).href = change();
	const found = [{ href: '/home' }];
	change(found.findLast((link) => link.href));
	const whole = [{ href: '/home' }];
	whole.forEach((link, index, all) => change(all));
	const nested = [{ href: '/home', next: { href: '/about' } }];
	nested.map(({ next }) => change(next));
	const values = { home: { href: '/home' } };
	for (const value of Object.values(values)) change(value);
	const chained = [{ href: '/home' }];
	chained.filter((link) => link.href).forEach((link) => change(link));
	const frozen = { inner: { href: '/home' } };
	change(Object.freeze(frozen));
</script>

<a href={looped[0].href}>Go</a>
<a href={assigned[0].href}>Go</a>
<a href={last[0].href}>Go</a>
<a href={found[0].href}>Go</a>
<a href={whole[0].href}>Go</a>
<a href={nested[0].next.href}>Go</a>
<a href={values.home.href}>Go</a>
<a href={chained[0].href}>Go</a>
<a href={frozen.inner.href}>Go</a>

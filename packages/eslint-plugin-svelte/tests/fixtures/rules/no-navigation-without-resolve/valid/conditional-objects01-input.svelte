<script>
	import { change } from './change.js';

	let { active } = $props();
	const first = active ? { href: '/home' } : { href: '/about' };
	change(first);
	const second = { nested: { href: '/home' }, other: null };
	change(second.other ?? second.nested);
	const third = { href: '/home' };
	const alias = active ? third : null;
	alias.href = change();
</script>

<a href={first.href}>Go</a>
<a href={second.nested.href}>Go</a>
<a href={third.href}>Go</a>

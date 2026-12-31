<script>
	import * as paths from '$app/paths';
	import { resolve } from '$app/paths';

	const r = resolve;
	const { resolve: s, base, asset: a } = paths;
	const p = paths;
	const t = p.resolve;
	const b = p.base;
</script>

<a href={r('/home')}>Home</a>
<a href={s('/home')}>Home</a>
<a href={t('/home')}>Home</a>
<a href={p.resolve('/home')}>Home</a>
<a href={base + '/home'}>Home</a>
<a href={b + '/home'}>Home</a>
<a href={a('/files') + '/a.pdf'}>File</a>

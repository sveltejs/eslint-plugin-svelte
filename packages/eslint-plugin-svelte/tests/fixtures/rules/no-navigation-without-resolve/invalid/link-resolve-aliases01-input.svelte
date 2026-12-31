<script>
	import * as paths from '$app/paths';
	import { resolve } from '$app/paths';

	const r = resolve;
	const { resolve: s, base } = paths;
	const p = paths;
	const t = p.resolve;
</script>

<a href={r('/home') + '/edit'}>Edit</a>
<a href={s('/home') + '/edit'}>Edit</a>
<a href={t('/home') + '/edit'}>Edit</a>
<a href={p.resolve('/home') + '/edit'}>{base}</a>

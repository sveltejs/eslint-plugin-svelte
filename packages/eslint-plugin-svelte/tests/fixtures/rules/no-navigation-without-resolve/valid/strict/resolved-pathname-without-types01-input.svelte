<script lang="ts">
	import { goto } from '$app/navigation';
	import { resolve } from '$app/paths';
	import type { ResolvedPathname } from '$app/types';

	function go(href: ResolvedPathname) {
		goto(href + '?tab=1');
		goto(`${href}#top`);
	}
	const annotated: ResolvedPathname = get();
	let {
		a = resolve('/home'),
		b = get(),
		c: renamed = get(),
		d,
		e,
		f
	}: {
		a?: ResolvedPathname;
		b?: ResolvedPathname;
		c?: ResolvedPathname | undefined;
		d: ResolvedPathname | null;
		e?: ResolvedPathname | null | undefined;
		f: ResolvedPathname;
	} = $props();

	goto(annotated + '?tab=1');
	goto(a);
	goto(a + '?tab=1');
	goto(b + '?tab=1');
	goto(renamed + '?tab=1');
	goto(d);
	goto(e);
	goto(f + '?tab=1');
	goto(get() as ResolvedPathname | null);

	goto(resolve<'/a'>('/a'));
	goto(resolve<'/a'>('/a'));
	goto((resolve as typeof resolve)('/a'));
</script>

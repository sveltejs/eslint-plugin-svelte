<script lang="ts">
	import type { ResolvedPathname } from '$app/types';

	let {
		paths,
		labels,
		link,
		locale
	}: {
		paths: ResolvedPathname[];
		labels: { en: ResolvedPathname; fr: ResolvedPathname };
		link: { href: ResolvedPathname };
		locale: 'en' | 'fr';
	} = $props();
</script>

<a href={paths[0]}>No other value</a>
<a href={labels[locale] ?? '/test'}>The type has each key</a>
<a href={labels.en ?? '/test'}>The type has the key</a>
<a href={link?.href ?? '/test'}>The object is not optional</a>

<script lang="ts">
	import { resolve } from '$app/paths';
	import * as paths from '$app/paths';

	const post = resolve<'/posts/[slug]'>;
	const fromNamespace = paths.resolve<'/posts/[slug]'>;
	const cast = resolve as typeof resolve<'/a'>;
	const alias = cast;
</script>

<a href={post('/posts/[slug]', { slug: 'hello' })}>Hello</a>
<a href={fromNamespace('/posts/[slug]', { slug: 'hello' })}>Hello</a>
<a href={alias('/a')}>A</a>
<a href={resolve<'/a'>('/a')}>A</a>
<a href={resolve<'/a'>('/a')}>A</a>

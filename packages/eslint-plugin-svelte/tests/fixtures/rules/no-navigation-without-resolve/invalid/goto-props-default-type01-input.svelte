<script lang="ts">
	import { goto } from '$app/navigation';
	import { withBase } from './_links';

	declare function fallback(): '/a' | '/b';

	let { to = fallback(), other: renamed = fallback() }: { to?: '/a' | '/b'; other?: '/a' } =
		$props();
	const { c = withBase('/c') } = {} as { c?: string };
	const { d = withBase('/d') } = $state({ d: undefined as string | undefined });

	goto(to);
	goto(renamed);
	// Not reported: the type comes from the default value, which is a function result.
	goto(c);
	goto(d);
</script>

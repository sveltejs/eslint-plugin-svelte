<script>
	import { goto } from '$app/navigation';
	import { base } from '$app/paths';
	import * as paths from '$app/paths';

	// `/` is used only when there is no base path.
	goto(base ? base : '/');
	goto(!base ? '/' : base);
	goto(paths.base ? `${paths.base}/about` : '/about');
</script>

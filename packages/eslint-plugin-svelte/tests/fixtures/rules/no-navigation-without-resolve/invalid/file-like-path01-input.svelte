<script>
	import { goto, pushState, replaceState, preloadData, preloadCode } from '$app/navigation';

	goto('/users/john.doe');
	pushState('/v1.2', {});
	replaceState('/v1.2', {});
	preloadData('/users/john.doe');
	preloadCode('/users/john.doe');
</script>

<form action="/api/upload.php"><button formaction="/api/draft.php">Save</button></form>
<a href="/manual.pdf">Manual</a>

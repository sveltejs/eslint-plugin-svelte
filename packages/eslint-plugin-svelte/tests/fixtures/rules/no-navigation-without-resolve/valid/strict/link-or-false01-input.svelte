<script>
	import { resolve } from '$app/paths';

	const show = false;
</script>

<a href="{resolve('/settings')}{show || '?tab=team'}">False is not used</a>
<a href={show || resolve('/settings')}>False is not used</a>

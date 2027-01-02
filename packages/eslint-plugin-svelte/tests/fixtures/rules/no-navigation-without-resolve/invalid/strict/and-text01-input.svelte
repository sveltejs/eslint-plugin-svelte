<script lang="ts">
	import { resolve } from '$app/paths';

	export let ready: boolean;
</script>

<a href="{resolve('/test')}{ready && '?a=1'}">After resolve()</a>
<a href="{ready && '#intro'}/more">Before a text</a>
<a href={ready && '#intro'}>Not a text</a>

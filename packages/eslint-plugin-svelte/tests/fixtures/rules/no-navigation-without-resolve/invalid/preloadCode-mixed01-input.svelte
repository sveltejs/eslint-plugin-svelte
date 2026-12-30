<script>
	import { preloadCode } from '$app/navigation';
	import { resolve } from '$app/paths';

	let { cond } = $props();

	preloadCode(cond ? resolve('/foo') : 'blog');
	preloadCode(cond ? resolve('/foo') : '');
	preloadCode(cond ? resolve('/foo') : '?query');
	preloadCode(cond ? resolve('/foo') : '#hash');
	preloadCode(cond ? resolve('/foo') : 'https://example.com');
	preloadCode(cond ? cond : 'blog');
</script>

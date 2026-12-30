<script>
	import { preloadCode } from '$app/navigation';
	import { resolve, base } from '$app/paths';

	let { cond, path } = $props();

	preloadCode(cond ? resolve('/foo') : resolve('/bar'));
	preloadCode(cond ? resolve('/foo') : undefined);
	preloadCode(cond ? resolve('/foo') : null);
	preloadCode(cond ? `${base}/foo` : path);
</script>

<script>
	import { preloadCode } from '$app/navigation';
	import { page } from '$app/state';

	let target = page.url.href;
	export function update(primary, fallback) {
		target = fallback ?? target;
		target = primary ?? target;
		return preloadCode(target);
	}
</script>

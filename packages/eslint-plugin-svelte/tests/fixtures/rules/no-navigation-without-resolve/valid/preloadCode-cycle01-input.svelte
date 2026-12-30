<script>
	import { preloadCode } from '$app/navigation';
	import { resolve } from '$app/paths';

	let target = resolve('/home');
	let other = resolve('/home');
	export function update(primary, fallback) {
		target = fallback ?? target;
		target = primary ?? target;
		other = primary ? other : fallback ? other : target;
		other = fallback ? other : primary ? target : other;
		return [preloadCode(target), preloadCode(other)];
	}
</script>

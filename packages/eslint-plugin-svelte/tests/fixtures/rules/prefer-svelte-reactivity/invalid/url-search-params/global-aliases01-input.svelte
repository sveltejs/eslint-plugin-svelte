<script>
	import { browser } from '$app/environment';

	const root = browser ? window : globalThis;
	const params = new root.URLSearchParams();

	function update() {
		params.delete('debug');
	}
</script>

<button onclick={update}>{params.size}</button>

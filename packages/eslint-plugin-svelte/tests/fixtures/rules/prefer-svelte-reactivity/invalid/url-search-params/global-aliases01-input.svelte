<script>
	import { browser } from '$app/environment';

	const root = browser ? window : globalThis;
	const params = new root.URLSearchParams();
	const map = new root.Map();

	function update() {
		params.delete('debug');
		map.clear();
	}
</script>

<button onclick={update}>{params.size}{map.size}</button>

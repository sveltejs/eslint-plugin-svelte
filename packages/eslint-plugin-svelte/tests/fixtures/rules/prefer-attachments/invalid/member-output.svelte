<script>
	import { fromAction } from 'svelte/attachments';
	import * as actions from './actions.js';
	class Tracker {
		el = $state();
		track(node) {
			this.el = node;
		}
	}
	const tracker = new Tracker();
</script>

<div {@attach fromAction(actions.foo)}></div>
<div use:tracker.track></div>
<div use:actions.group.foo></div>

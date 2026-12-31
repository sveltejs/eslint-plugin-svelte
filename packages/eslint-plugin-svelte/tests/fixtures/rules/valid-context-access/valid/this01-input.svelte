<script>
	import { getContext } from 'svelte';

	class Runner {
		value = this.then(() => getContext('field'));
		arrow = () => this.then(() => getContext('arrow'));
		static {
			this.then(() => getContext('static'));
		}
		run() {
			return this.then(() => getContext('method'));
		}
		static then(callback) {
			return callback();
		}
		then(callback) {
			return callback();
		}
	}
	const runner = {
		run() {
			const self = this;
			return [this.then(() => getContext('a')), self.then(() => getContext('b'))];
		},
		start: function () {
			return [1].map(() => this.then(() => getContext('c')));
		},
		then: (callback) => callback()
	};
	console.log(new Runner().run(), runner.run(), runner.start());
</script>

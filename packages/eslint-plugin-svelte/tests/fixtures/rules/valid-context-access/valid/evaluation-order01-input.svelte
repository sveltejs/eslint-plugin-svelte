<script>
	import { getContext } from 'svelte';

	async function declaration() {
		const { theme = await Promise.resolve('light') } = getContext('settings') ?? {};
		console.log(theme);
	}
	declaration();

	async function assignment() {
		let theme;
		({ theme = await Promise.resolve('light') } = getContext('settings') ?? {});
		console.log(theme);
	}
	assignment().then(() => {});

	async function chained() {
		let a, b;
		({ a = await Promise.resolve(1) } = { b = await Promise.resolve(2) } = getContext('c') ?? {});
		console.log(a, b);
	}
	chained();

	async function nested() {
		const { a: { b = await Promise.resolve(1) } = {}, [await Promise.resolve('c')]: c } =
			getContext('settings') ?? {};
		console.log(b, c);
	}
	nested();

	async function loops() {
		for (const { theme = await Promise.resolve('light') } of getContext('settings') ?? []) {
			console.log(theme);
		}
	}
	loops();

	async function keys() {
		for (const [first = await Promise.resolve('a')] in getContext('settings') ?? {}) {
			console.log(first);
		}
	}
	keys();

	async function init() {
		for (let { i = await Promise.resolve(0) } = getContext('range') ?? {}; i < 3; i++) {
			console.log(i);
		}
	}
	init();

	async function innerDefault(options) {
		const { preferences: { theme = await Promise.resolve(1) } = getContext('a') ?? {} } = options;
		const [[first = theme] = []] = [];
		console.log(first);
	}
	innerDefault({});

	async function innerAssignment(options) {
		let theme;
		({ preferences: [theme = await Promise.resolve(1)] = getContext('b') ?? [] } = options);
		console.log(theme);
	}
	innerAssignment({});

	async function innerTarget(values) {
		// The target is evaluated before the default value.
		[values[getContext('d')] = await Promise.resolve(1)] = [];
	}
	innerTarget({});

	async function failedValue(parse) {
		try {
			const { [await Promise.resolve('a')]: a } = parse();
			console.log(a);
		} catch {
			getContext('e');
		}
	}
	failedValue(() => null);
</script>

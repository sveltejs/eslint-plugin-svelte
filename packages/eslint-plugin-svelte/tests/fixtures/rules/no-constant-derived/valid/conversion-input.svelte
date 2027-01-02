<script>
	import { url, params, now, items, session, Item } from './state.svelte.js';

	let count = $state(0);
	const counter = {
		valueOf() {
			return count;
		}
	};
	const urls = [url];
	const { started } = session;

	let href = $derived(`${url}`);
	let query = $derived(`?${params}`);
	let timestamp = $derived(+now);
	let elapsed = $derived(now - 500);
	let csv = $derived(`${items}`);
	let next = $derived(counter + 1);
	let negative = $derived(-counter);
	let inverted = $derived(~counter);
	let isPositive = $derived(counter > 0);
	let isZero = $derived(counter == 0);
	let list = $derived(`${urls}`);
	let keyed = $derived({ [url]: true });
	let isItem = $derived(url instanceof Item);
	let startedAt = $derived(+started);
</script>

{href}{query}{timestamp}{elapsed}{csv}{next}{negative}{inverted}{isPositive}{isZero}{list}{keyed}
{isItem}{startedAt}

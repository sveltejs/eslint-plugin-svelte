/** Calls the value, in a `Path`. */
export const CALL = Symbol('call');
/** Creates an instance of the value, in a `Path`. */
export const NEW = Symbol('new');
/** Every element of an array, in a `Path`. Other ranges are written in the same way, e.g. `1-3`. */
export const EVERY = '0-Infinity';
/** An element of an array at an unknown index, in a `Path`. */
export const SOME = '?';

/** Accesses a property or an element, or uses the value. */
export type Key = string | symbol;

/** When a known function calls the callback. */
export type Step =
	/** While the known function runs. */
	| 'now'
	/** At any time, with the component that was active when the known function was called. */
	| 'active'
	/** At any time, without an active component. */
	| 'later'
	/** When the result of the known function is used in this way. */
	| readonly Key[];

/**
 * Tells when a known function uses the argument in the way of the path, e.g. `[CALL]`.
 * Returns null if it does not.
 */
export type KnownFunction = (path: readonly Key[], index: number) => Step | null;

const callNow = useArgument(0, 'now', [CALL]);
const callLater = useArgument(0, 'later', [CALL]);
const callLaterWithCleanup = useArgument(0, 'later', [CALL], [CALL, CALL]);

/** The functions of Svelte, by module and name. */
const SVELTE_FUNCTIONS: Record<string, Record<string, KnownFunction>> = {
	svelte: {
		onMount: callLaterWithCleanup,
		beforeUpdate: callLater,
		afterUpdate: callLater,
		onDestroy: callLater,
		untrack: returnResult('now'),
		flushSync: returnResult('now'),
		setContext: returnArgument(1)
	},
	'svelte/attachments': { fromAction },
	'svelte/events': { on: listen(2) },
	'svelte/legacy': {
		handlers: wrap,
		once: wrap,
		preventDefault: wrap,
		run: useArgument(0, 'active', [CALL]),
		self: wrap,
		stopImmediatePropagation: wrap,
		stopPropagation: wrap,
		trusted: wrap
	}
};

/** The global functions, the runes, and the functions of Svelte, e.g. `svelte:onMount`. */
export const KNOWN_FUNCTIONS = new Map<string, KnownFunction>([
	...Object.entries(SVELTE_FUNCTIONS).flatMap(([source, functions]) =>
		Object.entries(functions).map(([name, known]) => [`${source}:${name}`, known] as const)
	),
	['Array.from', copyElements],
	['setTimeout', callLater],
	['setInterval', callLater],
	['setImmediate', callLater],
	['queueMicrotask', callLater],
	['requestAnimationFrame', callLater],
	['requestIdleCallback', callLater],
	['addEventListener', listen(1)],
	['Promise', callNow],
	['$state', returnArgument(0)],
	['$state.raw', returnArgument(0)],
	['$bindable', returnArgument(0)],
	['$derived', returnArgument(0)],
	['$derived.by', returnResult('active')],
	['$effect', callInEffect],
	['$effect.pre', callInEffect],
	['$effect.root', returnResult('active')]
]);

/** The methods of unknown objects. They are assumed to be the methods of arrays, promises, etc. */
export const METHODS = new Map<string, KnownFunction>([
	['addEventListener', listen(1)],
	...['then', 'catch', 'finally'].map((name) => [name, callLaterAnyArgument] as const),
	...[
		'every',
		'filter',
		'find',
		'findIndex',
		'findLast',
		'findLastIndex',
		'forEach',
		'reduce',
		'reduceRight',
		'some',
		'sort',
		'toSorted'
	].map((name) => [name, callNow] as const),
	['flatMap', flatMapElements],
	['map', mapElements]
]);

/** Returns the argument. */
function returnArgument(at: number): KnownFunction {
	return (path, index) => (index === at ? path : null);
}

/** Uses the argument in one of the given ways. */
function useArgument(at: number, step: Step, ...uses: Key[][]): KnownFunction {
	return (path, index) => (index === at && uses.some((use) => isPath(path, ...use)) ? step : null);
}

/** Calls the callback, and returns its result. */
function returnResult(step: Step): KnownFunction {
	return ([key, ...rest], index) =>
		index === 0 && key === CALL ? (rest.length ? rest : step) : null;
}

/** Listens to events with a function or an object. */
function listen(at: number): KnownFunction {
	return useArgument(at, 'later', [CALL], ['handleEvent', CALL]);
}

/** Returns a function that calls the arguments. */
function wrap(path: readonly Key[]): Step | null {
	return isPath(path, CALL) ? path : null;
}

/** Calls the callback in an effect, and the returned function when the effect is cleaned up. */
function callInEffect(path: readonly Key[], index: number): Step | null {
	return callLaterWithCleanup(path, index) && (path.length === 1 ? 'active' : 'later');
}

/** Returns an attachment that calls the action, and the function that returns its argument. */
function fromAction(path: readonly Key[], index: number): Step | null {
	if (isPath(path, CALL)) return path;
	if (index !== 0) return null;
	if (isPath(path, CALL, 'destroy', CALL)) return [CALL, CALL];
	return isPath(path, CALL, 'update', CALL) ? [CALL] : null;
}

/** Calls the callback, and returns an array of the results. */
function mapElements([key, ...rest]: readonly Key[], index: number): Step | null {
	if (index !== 0 || key !== CALL) return null;
	return rest.length ? [EVERY, ...rest] : 'now';
}

/** Like `mapElements`, but adds the elements of a returned array instead of the array. */
function flatMapElements(path: readonly Key[], index: number): Step | null {
	const [, ...rest] = path;
	// The first result starts at the same index in the returned array.
	return index === 0 && path[0] === CALL && isElementKey(rest[0]) ? rest : mapElements(path, index);
}

/** Returns an array of the elements, or of the results of the callback in the second argument. */
function copyElements(path: readonly Key[], index: number): Step | null {
	if (index === 0) return isElementKey(path[0]) ? path : null;
	return mapElements(path, index - 1);
}

/** Calls any of the arguments when the promise is settled. */
function callLaterAnyArgument(path: readonly Key[]): Step | null {
	return isPath(path, CALL) ? 'later' : null;
}

/** Checks whether the path consists of the given keys. */
export function isPath(path: readonly unknown[], ...expected: Key[]): boolean {
	return path.length === expected.length && path.every((key, index) => key === expected[index]);
}

/** Checks whether the key accesses an element of an array. */
export function isElementKey(key: unknown): key is string {
	return typeof key === 'string' && (key === SOME || getRange(key) != null);
}

/** Checks whether the key accesses the property or the element of the given name. */
export function matchesKey(key: unknown, name: string | null): boolean {
	if (name == null || typeof key !== 'string') return false;
	const range = /^\d+$/u.test(name) ? getRange(key) : null;
	return key === name || (range != null && range[0] <= Number(name) && Number(name) <= range[1]);
}

/** Moves the key of an element to another position. Returns null if the index is negative. */
export function moveElement(key: string, offset: number): string | null {
	const range = getRange(key);
	if (!range) return SOME;
	const [first, last] = range.map((index) => index + offset);
	if (last < 0) return null;
	return first === last ? String(first) : `${Math.max(0, first)}-${last}`;
}

/** Limits the key to an array of the given length, e.g. `0-2` for every element of 3. */
export function limitElement(key: string, length: number): string {
	return key.replace('Infinity', String(length - 1));
}

/** Gets the first and the last index that the key accesses. */
function getRange(key: string): [number, number] | null {
	const match = /^(\d+)(?:-(\d+|Infinity))?$/u.exec(key);
	return match && [Number(match[1]), Number(match[2] ?? match[1])];
}

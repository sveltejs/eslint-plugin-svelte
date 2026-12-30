const SIDES = ['top', 'right', 'bottom', 'left'];
const LOGICAL_SIDES = ['block-start', 'block-end', 'inline-start', 'inline-end'];
const CORNERS = ['top-left', 'top-right', 'bottom-right', 'bottom-left'];

/** Common properties that no other property in this file sets */
const STANDALONE_PROPERTIES = [
	'accent-color',
	'aspect-ratio',
	'backdrop-filter',
	'background-blend-mode',
	'border-collapse',
	'box-shadow',
	'box-sizing',
	'clear',
	'clip-path',
	'color',
	'content',
	'cursor',
	'direction',
	'display',
	'fill',
	'filter',
	'float',
	'isolation',
	'letter-spacing',
	'mix-blend-mode',
	'object-fit',
	'object-position',
	'opacity',
	'order',
	'outline-offset',
	'overflow-wrap',
	'perspective',
	'pointer-events',
	'position',
	'resize',
	'rotate',
	'scale',
	'stroke',
	'table-layout',
	'text-align',
	'text-indent',
	'text-overflow',
	'text-shadow',
	'text-transform',
	'touch-action',
	'transform',
	'transform-origin',
	'translate',
	'user-select',
	'vertical-align',
	'visibility',
	'white-space',
	'will-change',
	'word-break',
	'word-spacing',
	'z-index'
];

/**
 * Common properties that can set the same value as another one of the group.
 * Only the properties in the same list are independent of each other.
 */
const PROPERTY_GROUPS: string[][][] = [
	...['margin', 'padding'].map((name) => [
		[name],
		withPrefix(name, SIDES),
		withPrefix(name, ['block', 'inline']),
		withPrefix(name, LOGICAL_SIDES)
	]),
	[['inset'], SIDES, withPrefix('inset', ['block', 'inline']), withPrefix('inset', LOGICAL_SIDES)],
	...['', 'min-', 'max-'].map((prefix) => [
		[`${prefix}width`, `${prefix}height`],
		[`${prefix}inline-size`, `${prefix}block-size`]
	]),
	[
		['border'],
		withPrefix('border', SIDES),
		withPrefix('border', ['width', 'style', 'color']),
		SIDES.flatMap((side) => withPrefix(`border-${side}`, ['width', 'style', 'color']))
	],
	[['border-radius'], CORNERS.map((corner) => `border-${corner}-radius`)],
	[
		['background'],
		withPrefix('background', [
			'attachment',
			'clip',
			'color',
			'image',
			'origin',
			'position',
			'repeat',
			'size'
		])
	],
	[['font'], [...withPrefix('font', ['family', 'size', 'style', 'weight']), 'line-height']],
	[['outline'], withPrefix('outline', ['color', 'style', 'width'])],
	[['text-decoration'], withPrefix('text-decoration', ['color', 'line', 'style', 'thickness'])],
	[['list-style'], withPrefix('list-style', ['image', 'position', 'type'])],
	[['overflow'], withPrefix('overflow', ['x', 'y'])],
	[['flex'], withPrefix('flex', ['basis', 'grow', 'shrink'])],
	[['flex-flow'], withPrefix('flex', ['direction', 'wrap'])],
	[['gap'], ['row-gap', 'column-gap']],
	...['content', 'items', 'self'].map((name) => [
		[`place-${name}`],
		[`align-${name}`, `justify-${name}`]
	]),
	[['grid-template'], withPrefix('grid-template', ['areas', 'columns', 'rows'])],
	[
		['grid-area'],
		['grid-row', 'grid-column'],
		['grid-row-start', 'grid-row-end', 'grid-column-start', 'grid-column-end']
	],
	[['transition'], withPrefix('transition', ['delay', 'duration', 'property', 'timing-function'])],
	[
		['animation'],
		withPrefix('animation', [
			'delay',
			'direction',
			'duration',
			'fill-mode',
			'iteration-count',
			'name',
			'play-state',
			'timing-function'
		])
	]
];

/** The group and the list of each known property */
const KNOWN_PROPERTIES = new Map<string, { group: string[][]; list: string[] }>(
	[...PROPERTY_GROUPS, ...STANDALONE_PROPERTIES.map((name) => [[name]])].flatMap((group) =>
		group.flatMap((list) => list.map((name) => [name, { group, list }] as const))
	)
);

/** Adds the prefix to the names */
function withPrefix(prefix: string, names: string[]): string[] {
	return names.map((name) => `${prefix}-${name}`);
}

/**
 * Checks whether two different properties never set the same value, e.g. `margin-top` and `color`.
 * Returns false if it is not known, so a new shorthand of CSS is safe without a change here.
 */
export function areIndependentProperties(a: string, b: string): boolean {
	if (a.startsWith('--') || b.startsWith('--')) {
		// Custom properties are case-sensitive, and nothing else sets them.
		return a !== b;
	}
	const knownA = KNOWN_PROPERTIES.get(a.toLowerCase());
	const knownB = KNOWN_PROPERTIES.get(b.toLowerCase());
	if (!knownA || !knownB || a.toLowerCase() === b.toLowerCase()) {
		return false;
	}
	return knownA.group !== knownB.group || knownA.list === knownB.list;
}

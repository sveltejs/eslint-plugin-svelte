import type { TSESTree } from '@typescript-eslint/types';
import type { Variable } from '@typescript-eslint/scope-manager';
import type { AST } from 'svelte-eslint-parser';
import type { RuleContext } from '../types.js';
import { FindVariableContext } from './ast-utils.js';
import { getSvelteVersion } from './svelte-context.js';

/** Stands for any text in a value that is not known. */
const UNKNOWN = '\0';
const FALSY = [null, undefined, false, 0, NaN, ''];
/** With more values than this, the rest of the value is treated as unknown. */
const MAX_VALUES = 256;

type Value = TSESTree.Literal['value'] | undefined;

/** Finds all values that an expression may have. */
class ValueFinder {
	private readonly variables: FindVariableContext;

	// FindVariableContext finds the variable of each identifier only once.
	private readonly found = new Map<TSESTree.Identifier, Value[]>();

	public constructor(context: RuleContext) {
		this.variables = new FindVariableContext(context);
	}

	public find(node: TSESTree.Node): Value[] {
		switch (node.type) {
			case 'Literal':
				return [node.value];
			case 'TemplateLiteral':
				return node.quasis.reduce<Value[]>(
					(values, quasi, index) =>
						combine(
							values,
							index === 0 ? [''] : this.find(node.expressions[index - 1]),
							(a, b) => `${a}${b}${quasi.value.cooked}`
						),
					['']
				);
			case 'BinaryExpression':
				return node.operator === '+'
					? combine(this.find(node.left), this.find(node.right), add)
					: [UNKNOWN];
			case 'ConditionalExpression':
				return [...this.find(node.consequent), ...this.find(node.alternate)];
			case 'LogicalExpression':
				return this.findLogical(node);
			case 'TSAsExpression':
			case 'TSSatisfiesExpression':
			case 'TSNonNullExpression':
				return this.find(node.expression);
			case 'CallExpression':
				return node.callee.type === 'Identifier' &&
					['$derived', '$state'].includes(node.callee.name) &&
					node.arguments.length === 1
					? this.find(node.arguments[0])
					: [UNKNOWN];
			case 'Identifier': {
				const values = this.found.get(node) ?? this.findIdentifier(node);
				this.found.set(node, values);
				return values;
			}
			default:
				return [UNKNOWN];
		}
	}

	private findLogical({ operator, left, right }: TSESTree.LogicalExpression): Value[] {
		const leftValues = this.find(left).flatMap((value) =>
			/^\0+$/u.test(String(value)) ? [...FALSY, UNKNOWN] : [value]
		);
		return [
			...leftValues.filter((value) => !usesRight(operator, value)),
			...(leftValues.some((value) => usesRight(operator, value)) ? this.find(right) : [])
		];
	}

	private findIdentifier(node: TSESTree.Identifier): Value[] {
		const variable = this.variables.findVariable(node);
		if (node.name === 'undefined' && !variable?.identifiers.length) {
			return [undefined];
		}
		const init = variable && findConstantInit(variable);
		return init ? this.find(init) : [UNKNOWN];
	}
}

/**
 * Finds the class names that the element always has, whatever the values of the expressions are.
 * It lists all possible values of the attribute, and returns the names that are in all of them.
 */
export function findCertainClassNames(
	context: RuleContext,
	attribute: AST.SvelteAttribute
): string[] {
	let classes: Value[] = [''];
	for (const part of attribute.value) {
		classes =
			part.type === 'SvelteLiteral'
				? combine(classes, [part.value], (a, b) => `${a}${b}`)
				: combine(
						classes,
						new ValueFinder(context).find(part.expression),
						(a, b) => `${a}${toAttributeText(b, attribute.value.length === 1)}`
					);
	}
	const [first, ...others] = classes.map((value) => String(value).split(/\s+/u));
	return [...new Set(first)].filter(
		(name) =>
			name !== '' && !name.includes(UNKNOWN) && others.every((names) => names.includes(name))
	);
}

/** Converts the value of an expression to the text that Svelte writes in the attribute. */
function toAttributeText(value: Value, isWholeValue: boolean): string {
	if (isWholeValue) {
		return String(value || '');
	}
	// Next to other text, Svelte 3 and 4 write `null` and `undefined` as they are.
	return String(getSvelteVersion() === '3/4' ? value : (value ?? ''));
}

/** Calculates the result for every pair of values. */
function combine(left: Value[], right: Value[], calc: (l: Value, r: Value) => Value): Value[] {
	const values = left.length * right.length > MAX_VALUES ? [UNKNOWN] : right;
	return [...new Set(left.flatMap((l) => values.map((r) => calc(l, r))))];
}

/** Checks whether a logical expression with this left value results in its right side. */
function usesRight(operator: TSESTree.LogicalExpression['operator'], left: Value): boolean {
	if (operator === '??') {
		return left === null || left === undefined;
	}
	return operator === '&&' ? Boolean(left) : !left;
}

function add(left: Value, right: Value): Value {
	const hasText = [left, right].some((value) => typeof value === 'string' && value !== UNKNOWN);
	// Without a text, this may add numbers.
	return hasText ? `${left}${right}` : UNKNOWN;
}

/** Finds the initial value of a variable that never changes. */
function findConstantInit(variable: Variable): TSESTree.Expression | null {
	const declarator = variable.identifiers[0]?.parent;
	if (declarator?.type !== 'VariableDeclarator' || variable.identifiers.length > 1) {
		return null;
	}
	const mayChange =
		declarator.parent.kind !== 'const' &&
		// `export let` is a prop.
		(declarator.parent.parent.type === 'ExportNamedDeclaration' ||
			variable.references.some(
				(reference) =>
					(reference.isWrite() && !reference.init) ||
					reference.identifier.parent?.type === 'ExportSpecifier'
			));
	return mayChange ? null : declarator.init;
}

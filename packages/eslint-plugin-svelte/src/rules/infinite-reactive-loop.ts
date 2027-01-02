import type { TSESTree } from '@typescript-eslint/types';
import type { AST } from 'svelte-eslint-parser';
import { ReferenceTracker } from '@eslint-community/eslint-utils';
import { createRule } from '../utils/index.js';
import type { RuleContext } from '../types.js';
import { findVariable } from '../utils/ast-utils.js';
import { traverseNodes } from 'svelte-eslint-parser';

/**
 * Get usage of `tick`
 */
function extractTickReferences(
	context: RuleContext
): { node: TSESTree.CallExpression; name: string }[] {
	const referenceTracker = new ReferenceTracker(context.sourceCode.scopeManager.globalScope!);
	const a = referenceTracker.iterateEsmReferences({
		svelte: {
			[ReferenceTracker.ESM]: true,
			tick: {
				[ReferenceTracker.CALL]: true
			}
		}
	});
	return Array.from(a).map(({ node, path }) => {
		return {
			node: node as TSESTree.CallExpression,
			name: path[path.length - 1]
		};
	});
}

/**
 * Get usage of `setTimeout`, `setInterval`, `queueMicrotask`
 */
function extractTaskReferences(
	context: RuleContext
): { node: TSESTree.CallExpression; name: string }[] {
	const referenceTracker = new ReferenceTracker(context.sourceCode.scopeManager.globalScope!);
	const a = referenceTracker.iterateGlobalReferences({
		setTimeout: { [ReferenceTracker.CALL]: true },
		setInterval: { [ReferenceTracker.CALL]: true },
		queueMicrotask: { [ReferenceTracker.CALL]: true }
	});
	return Array.from(a).map(({ node, path }) => {
		return {
			node: node as TSESTree.CallExpression,
			name: path[path.length - 1]
		};
	});
}

/**
 * If `node` is inside of one of `maybeAncestorNodes`, return true.
 */
function isInsideOfAny(maybeAncestorNodes: Set<TSESTree.Node>, node: TSESTree.Node): boolean {
	if (!maybeAncestorNodes.size) return false;
	let parent = node.parent;
	while (parent) {
		if (maybeAncestorNodes.has(parent)) return true;
		parent = parent.parent;
	}
	return false;
}

/**
 * Return true if `node` is a function call.
 */
function isFunctionCall(node: TSESTree.Node): boolean {
	if (node.type !== 'Identifier') return false;
	const { parent } = node;
	if (parent?.type !== 'CallExpression') return false;
	return parent.callee.type === 'Identifier' && parent.callee.name === node.name;
}

/**
 * Return true if `node` is a reactive variable.
 */
function isReactiveVariableNode(
	reactiveVariableReferences: Set<TSESTree.Node>,
	node: TSESTree.Node
): node is TSESTree.Identifier {
	if (node.type !== 'Identifier') return false;
	return reactiveVariableReferences.has(node);
}

/**
 * e.g. foo.bar = baz + 1
 * If node is `foo`, return true.
 * Otherwise, return false.
 */
function isNodeForAssign(node: TSESTree.Identifier): boolean {
	const { parent } = node;
	if (parent?.type === 'AssignmentExpression') {
		return parent.left.type === 'Identifier' && parent.left.name === node.name;
	}
	return (
		parent?.type === 'MemberExpression' &&
		parent.parent?.type === 'AssignmentExpression' &&
		parent.parent.left.type === 'MemberExpression' &&
		parent.parent.left.object.type === 'Identifier' &&
		parent.parent.left.object.name === node.name
	);
}

/**
 * Return true if `node` is inside of `then` or `catch`.
 */
function isPromiseThenOrCatchBody(node: TSESTree.Node): boolean {
	if (!getDeclarationBody(node)) return false;
	const { parent } = node;
	if (parent?.type !== 'CallExpression' || parent?.callee?.type !== 'MemberExpression') {
		return false;
	}
	const { property } = parent.callee;
	if (property?.type !== 'Identifier') return false;
	return ['then', 'catch'].includes(property.name);
}

/**
 * Get all reactive variable reference.
 */
function getReactiveVariableReferences(context: RuleContext) {
	const scopeManager = context.sourceCode.scopeManager;
	// Find the top-level (module or global) scope.
	// Any variable defined at the top-level (module scope or global scope) can be made reactive.
	const toplevelScope =
		scopeManager.globalScope?.childScopes.find((scope) => scope.type === 'module') ||
		scopeManager.globalScope;
	if (!toplevelScope) {
		return [];
	}

	// Extracts all reactive references to variables defined in the top-level scope.
	const reactiveVariableNodes: TSESTree.Identifier[] = [];
	for (const variable of toplevelScope.variables) {
		for (const reference of variable.references) {
			if (reference.identifier.type === 'Identifier' && !isFunctionCall(reference.identifier)) {
				reactiveVariableNodes.push(reference.identifier);
			}
		}
	}
	return reactiveVariableNodes;
}

/**
 * Get the names of all tracked reactive variables.
 */
function getTrackedVariableNames(
	reactiveVariableReferences: Set<TSESTree.Identifier>,
	ast: AST.SvelteReactiveStatement
) {
	const reactiveVariableNames = new Set<string>();
	for (const identifier of reactiveVariableReferences) {
		if (
			// If the identifier is within the reactive statement range,
			// it is used within the reactive statement.
			ast.range[0] <= identifier.range[0] &&
			identifier.range[1] <= ast.range[1]
		) {
			reactiveVariableNames.add(identifier.name);
		}
	}
	return reactiveVariableNames;
}

/**  */
function getDeclarationBody(
	node: TSESTree.Node,
	functionName?: string
): TSESTree.BlockStatement | TSESTree.Expression | null {
	if (
		node.type === 'VariableDeclarator' &&
		node.id.type === 'Identifier' &&
		(!functionName || node.id.name === functionName)
	) {
		if (node.init?.type === 'ArrowFunctionExpression' || node.init?.type === 'FunctionExpression') {
			return node.init.body;
		}
	} else if (
		node.type === 'FunctionDeclaration' &&
		node.id?.type === 'Identifier' &&
		(!functionName || node.id?.name === functionName)
	) {
		return node.body;
	} else if (!functionName && node.type === 'ArrowFunctionExpression') {
		return node.body;
	}
	return null;
}

/**  */
function getFunctionDeclarationNode(
	context: RuleContext,
	functionCall: TSESTree.Identifier
): TSESTree.BlockStatement | TSESTree.Expression | null {
	const variable = findVariable(context, functionCall);
	if (!variable) {
		return null;
	}
	for (const def of variable.defs) {
		if (def.type === 'FunctionName') {
			if (def.node.type === 'FunctionDeclaration') {
				return def.node.body;
			}
		}
		if (def.type === 'Variable') {
			if (
				def.node.init &&
				(def.node.init.type === 'FunctionExpression' ||
					def.node.init.type === 'ArrowFunctionExpression')
			) {
				return def.node.init.body;
			}
		}
	}
	return null;
}

/**
 * If the node is inside of a function, return true.
 *
 * e.g. `$: await foo()`
 * if `node` is `foo`, return false because reactive statement is not function.
 *
 * e.g. `const bar = () => foo()`
 * if `node` is `foo`, return true.
 *
 */
function isInsideOfFunction(node: TSESTree.Node) {
	let parent: TSESTree.Node | AST.SvelteReactiveStatement | null = node;
	while (parent) {
		parent = parent.parent as TSESTree.Node | AST.SvelteReactiveStatement | null;
		if (!parent) break;
		if (parent.type === 'FunctionDeclaration' && parent.async) return true;
		if (
			parent.type === 'VariableDeclarator' &&
			(parent.init?.type === 'FunctionExpression' ||
				parent.init?.type === 'ArrowFunctionExpression') &&
			parent.init?.async
		) {
			return true;
		}
	}
	return false;
}

/** Let's lint! */
function doLint(
	context: RuleContext,
	ast: TSESTree.Node,
	callFuncIdentifiers: TSESTree.Identifier[],
	/** The calls of `tick`, `setTimeout`, `setInterval` and `queueMicrotask` */
	differentMicroTaskCalls: Set<TSESTree.Node>,
	reactiveVariableNames: Set<string>,
	reactiveVariableReferences: Set<TSESTree.Node>,
	pIsSameTask: boolean
) {
	const processed = new Set<TSESTree.Node>();
	verifyInternal(ast, callFuncIdentifiers, pIsSameTask);

	/** verify for node */
	function verifyInternal(
		ast: TSESTree.Node,
		callFuncIdentifiers: TSESTree.Identifier[],
		pIsSameTask: boolean
	) {
		if (processed.has(ast)) {
			// Avoid infinite recursion with recursive references.
			return;
		}
		processed.add(ast);

		let isSameMicroTask = pIsSameTask;

		const differentMicroTaskEnterNodes = new Set<TSESTree.Node>();

		traverseNodes(ast, {
			enterNode(node) {
				// Promise.then() or Promise.catch() is called.
				if (isPromiseThenOrCatchBody(node)) {
					differentMicroTaskEnterNodes.add(node);
					isSameMicroTask = false;
				}

				// `tick`, `setTimeout`, `setInterval` , `queueMicrotask` is called
				if (isInsideOfAny(differentMicroTaskCalls, node)) {
					differentMicroTaskEnterNodes.add(node);
					isSameMicroTask = false;
				}

				// left side of await block
				if (
					node.parent?.type === 'AssignmentExpression' &&
					node.parent?.right.type === 'AwaitExpression' &&
					node.parent?.left === node
				) {
					differentMicroTaskEnterNodes.add(node);
					isSameMicroTask = false;
				}

				if (node.type === 'Identifier' && isFunctionCall(node)) {
					// traverse used functions body
					const functionDeclarationNode = getFunctionDeclarationNode(context, node);
					if (functionDeclarationNode) {
						verifyInternal(
							functionDeclarationNode,
							[...callFuncIdentifiers, node],
							isSameMicroTask
						);
					}
				}

				if (!isSameMicroTask) {
					if (
						isReactiveVariableNode(reactiveVariableReferences, node) &&
						reactiveVariableNames.has(node.name) &&
						isNodeForAssign(node)
					) {
						context.report({
							node,
							loc: node.loc,
							messageId: 'unexpected'
						});
						callFuncIdentifiers.forEach((callFuncIdentifier) => {
							context.report({
								node: callFuncIdentifier,
								loc: callFuncIdentifier.loc,
								messageId: 'unexpectedCall',
								data: {
									variableName: node.name
								}
							});
						});
					}
				}
			},
			leaveNode(node) {
				if (node.type === 'AwaitExpression') {
					if ((ast.parent?.type as string) === 'SvelteReactiveStatement') {
						// MEMO: It checks that `await` is used in reactive statement directly or not.
						// If `await` is used in inner function of a reactive statement, result of `isInsideOfFunction` will be `true`.
						if (!isInsideOfFunction(node)) {
							isSameMicroTask = false;
						}
					} else {
						isSameMicroTask = false;
					}
				}

				if (differentMicroTaskEnterNodes.has(node)) {
					isSameMicroTask = true;
				}
			}
		});
	}
}

export default createRule('infinite-reactive-loop', {
	meta: {
		docs: {
			description:
				"Svelte runtime prevents calling the same reactive statement twice in a microtask. But between different microtask, it doesn't prevent.",
			category: 'Possible Errors',
			recommended: true
		},
		schema: [],
		messages: {
			unexpected: 'Possibly it may occur an infinite reactive loop.',
			unexpectedCall:
				'Possibly it may occur an infinite reactive loop because this function may update `{{variableName}}`.'
		},
		type: 'suggestion',
		// Do not run this rule on Svelte 5 with runes.
		conditions: [
			{
				svelteVersions: ['3/4']
			},
			{
				svelteVersions: ['5'],
				runes: [false, 'undetermined']
			}
		]
	},
	create(context) {
		// These are the same for all reactive statements of the file.
		let differentMicroTaskCalls: Set<TSESTree.Node> | undefined,
			reactiveVariableReferences: Set<TSESTree.Identifier> | undefined;

		return {
			['SvelteReactiveStatement']: (ast: AST.SvelteReactiveStatement) => {
				differentMicroTaskCalls ??= new Set(
					[...extractTickReferences(context), ...extractTaskReferences(context)].map(
						({ node }) => node
					)
				);
				reactiveVariableReferences ??= new Set(getReactiveVariableReferences(context));

				doLint(
					context,
					ast.body,
					[],
					differentMicroTaskCalls,
					getTrackedVariableNames(reactiveVariableReferences, ast),
					reactiveVariableReferences,
					true
				);
			}
		};
	}
});

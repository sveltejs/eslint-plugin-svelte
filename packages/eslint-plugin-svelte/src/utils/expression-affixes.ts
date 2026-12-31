import type { TSESTree } from '@typescript-eslint/types';
import type { RuleContext } from '../types.js';
import { FindVariableContext } from './ast-utils.js';

export function extractExpressionPrefixVariable(
	context: RuleContext,
	expression: TSESTree.Expression
): TSESTree.Identifier | null {
	return extractExpressionPrefixVariableInternal(new FindVariableContext(context), expression);
}

// Variable prefix extraction

function extractExpressionPrefixVariableInternal(
	context: FindVariableContext,
	expression: TSESTree.Expression
): TSESTree.Identifier | null {
	switch (expression.type) {
		case 'BinaryExpression':
			return extractBinaryExpressionPrefixVariable(context, expression);
		case 'Identifier':
			return extractVariablePrefixVariable(context, expression);
		case 'MemberExpression':
			return extractMemberExpressionPrefixVariable(expression);
		case 'TemplateLiteral':
			return extractTemplateLiteralPrefixVariable(context, expression);
		default:
			return null;
	}
}

function extractBinaryExpressionPrefixVariable(
	context: FindVariableContext,
	expression: TSESTree.BinaryExpression
): TSESTree.Identifier | null {
	return expression.left.type !== 'PrivateIdentifier'
		? extractExpressionPrefixVariableInternal(context, expression.left)
		: null;
}

function extractVariablePrefixVariable(
	context: FindVariableContext,
	expression: TSESTree.Identifier
): TSESTree.Identifier | null {
	const variable = context.findVariable(expression);
	if (
		variable === null ||
		variable.identifiers.length !== 1 ||
		variable.identifiers[0].parent.type !== 'VariableDeclarator' ||
		variable.identifiers[0].parent.init === null
	) {
		return expression;
	}
	return (
		extractExpressionPrefixVariableInternal(context, variable.identifiers[0].parent.init) ??
		expression
	);
}

function extractMemberExpressionPrefixVariable(
	expression: TSESTree.MemberExpression
): TSESTree.Identifier | null {
	return expression.property.type === 'Identifier' ? expression.property : null;
}

function extractTemplateLiteralPrefixVariable(
	context: FindVariableContext,
	expression: TSESTree.TemplateLiteral
): TSESTree.Identifier | null {
	const literalParts = [...expression.expressions, ...expression.quasis].sort((a, b) =>
		a.range[0] < b.range[0] ? -1 : 1
	);
	for (const part of literalParts) {
		if (part.type === 'TemplateElement' && part.value.raw === '') {
			// Skip empty quasi in the begining
			continue;
		}
		if (part.type !== 'TemplateElement') {
			return extractExpressionPrefixVariableInternal(context, part);
		}
		return null;
	}
	return null;
}

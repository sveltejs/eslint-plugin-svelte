/* eslint @typescript-eslint/no-explicit-any: off -- util */
import type { RuleListener, RuleContext, RuleModule } from '../types.js';
import { Linter } from 'eslint';
import Module from 'module';

const require = Module.createRequire(import.meta.url);
/**
 * Define the wrapped core rule.
 */
export function defineWrapperListener(
	coreRule: RuleModule,
	context: RuleContext,
	proxyOptions: {
		createListenerProxy?: (listener: RuleListener) => RuleListener;
	}
): RuleListener {
	const listener = coreRule.create(context as any);

	const svelteListener = proxyOptions.createListenerProxy?.(listener) ?? listener;

	return svelteListener;
}

let ruleMap: Map<string, RuleModule> | null = null;

/**
 * Get the core rule implementation from the rule name
 */
export function getCoreRule(ruleName: string): RuleModule {
	try {
		const map: Map<string, RuleModule> = ruleMap
			? ruleMap
			: (ruleMap = (new Linter() as any).getRules());
		return map.get(ruleName)!;
	} catch {
		// getRules() is no longer available in flat config.
	}

	const { builtinRules } = require('eslint/use-at-your-own-risk');
	ruleMap = builtinRules;
	return builtinRules.get(ruleName) || null;
}

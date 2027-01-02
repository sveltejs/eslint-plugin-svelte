import { RuleTester } from '../../utils/eslint-compat.js';
import rule from '../../../src/rules/no-svelte-module-without-runes.js';
import { loadTestCases } from '../../utils/utils.js';

const tester = new RuleTester({
	languageOptions: {
		ecmaVersion: 'latest',
		sourceType: 'module'
	}
});

tester.run(
	'no-svelte-module-without-runes',
	rule as any,
	loadTestCases('no-svelte-module-without-runes', {
		additionals: { valid: [{ filename: 'Button.d.svelte.ts', code: 'export default Button;' }] }
	})
);

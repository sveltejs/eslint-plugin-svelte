import { RuleTester } from '../../utils/eslint-compat.js';
import rule from '../../../src/rules/no-restricted-svelte-ignore.js';
import { loadTestCases } from '../../utils/utils.js';

const tester = new RuleTester({
	languageOptions: {
		ecmaVersion: 'latest',
		sourceType: 'module'
	}
});

tester.run(
	'no-restricted-svelte-ignore',
	rule as any,
	loadTestCases('no-restricted-svelte-ignore')
);

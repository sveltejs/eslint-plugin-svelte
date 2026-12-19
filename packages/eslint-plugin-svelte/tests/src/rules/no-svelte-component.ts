import { RuleTester } from '../../utils/eslint-compat.js';
import rule from '../../../src/rules/no-svelte-component.js';
import { loadTestCases } from '../../utils/utils.js';

const tester = new RuleTester({
	languageOptions: {
		ecmaVersion: 'latest',
		sourceType: 'module'
	}
});

tester.run('no-svelte-component', rule as any, loadTestCases('no-svelte-component'));

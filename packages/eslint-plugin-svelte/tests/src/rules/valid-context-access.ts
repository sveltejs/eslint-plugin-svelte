import { RuleTester } from '../../utils/eslint-compat.js';
import rule from '../../../src/rules/valid-context-access.js';
import { loadTestCases } from '../../utils/utils.js';

const tester = new RuleTester({
	languageOptions: {
		ecmaVersion: 'latest',
		sourceType: 'module'
	}
});

tester.run('valid-context-access', rule as any, loadTestCases('valid-context-access'));

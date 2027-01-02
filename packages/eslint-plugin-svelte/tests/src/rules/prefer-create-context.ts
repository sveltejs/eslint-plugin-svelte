import { RuleTester } from '../../utils/eslint-compat.js';
import rule from '../../../src/rules/prefer-create-context.js';
import { loadTestCases } from '../../utils/utils.js';

const tester = new RuleTester({
	languageOptions: {
		ecmaVersion: 'latest',
		sourceType: 'module'
	}
});

tester.run('prefer-create-context', rule as any, loadTestCases('prefer-create-context'));

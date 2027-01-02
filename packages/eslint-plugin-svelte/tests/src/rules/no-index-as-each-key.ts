import { RuleTester } from '../../utils/eslint-compat.js';
import rule from '../../../src/rules/no-index-as-each-key.js';
import { loadTestCases } from '../../utils/utils.js';

const tester = new RuleTester({
	languageOptions: {
		ecmaVersion: 'latest',
		sourceType: 'module'
	}
});

tester.run('no-index-as-each-key', rule as any, loadTestCases('no-index-as-each-key'));

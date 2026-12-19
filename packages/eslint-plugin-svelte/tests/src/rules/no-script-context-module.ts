import { RuleTester } from '../../utils/eslint-compat.js';
import rule from '../../../src/rules/no-script-context-module.js';
import { loadTestCases } from '../../utils/utils.js';

const tester = new RuleTester({
	languageOptions: {
		ecmaVersion: 'latest',
		sourceType: 'module'
	}
});

tester.run('no-script-context-module', rule as any, loadTestCases('no-script-context-module'));

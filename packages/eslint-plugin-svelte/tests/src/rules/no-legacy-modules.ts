import { RuleTester } from '../../utils/eslint-compat.js';
import rule from '../../../src/rules/no-legacy-modules.js';
import { loadTestCases } from '../../utils/utils.js';

const tester = new RuleTester({
	languageOptions: {
		ecmaVersion: 'latest',
		sourceType: 'module'
	}
});

tester.run('no-legacy-modules', rule as any, loadTestCases('no-legacy-modules'));

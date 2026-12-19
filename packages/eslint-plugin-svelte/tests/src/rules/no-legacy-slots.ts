import { RuleTester } from '../../utils/eslint-compat.js';
import rule from '../../../src/rules/no-legacy-slots.js';
import { loadTestCases } from '../../utils/utils.js';

const tester = new RuleTester({
	languageOptions: {
		ecmaVersion: 'latest',
		sourceType: 'module'
	}
});

tester.run('no-legacy-slots', rule as any, loadTestCases('no-legacy-slots'));

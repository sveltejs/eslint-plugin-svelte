import { RuleTester } from '../../utils/eslint-compat.js';
import rule from '../../../src/rules/no-event-directive.js';
import { loadTestCases } from '../../utils/utils.js';

const tester = new RuleTester({
	languageOptions: {
		ecmaVersion: 'latest',
		sourceType: 'module'
	}
});

tester.run('no-event-directive', rule as any, loadTestCases('no-event-directive'));

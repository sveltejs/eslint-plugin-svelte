import { RuleTester } from '../../utils/eslint-compat.js';
import rule from '../../../src/rules/prefer-attachments.js';
import { loadTestCases } from '../../utils/utils.js';

const tester = new RuleTester({
	languageOptions: {
		ecmaVersion: 'latest',
		sourceType: 'module'
	}
});

tester.run('prefer-attachments', rule as any, loadTestCases('prefer-attachments'));

<script>
	import { answers, labels } from './stores';
	const questions = [{ id: 1, active: true }];
</script>

{$labels[$answers[questions.find((q) => q.active).id]]}
{$labels[questions.map((q) => $answers[q.id])[0]]}
{#each questions as question}
	{$labels[questions.find((q) => q.id === question.id).id]}
	{$labels[questions.find((question) => question.active).id]}
{/each}

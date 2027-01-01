<svelte:options customElement={{ tag: 'my-element' }} />

{#if $$slots.title}<slot name="title" />{/if}

<script context="module">
  export const shared = "shared";
</script>

<script>
  export const name = "notice";
</script>

{#each [1, 2] as item}
  <p class={name}>{item}</p>
  <b class={shared}>{item}</b>
{/each}

<style>
  .notice {
    color: red;
  }

  .shared {
    color: red;
  }
</style>

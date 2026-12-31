<script lang="ts">
  type Variant = "primary" | "secondary";
  const a = <Variant>"primary";
  const b = "second" as const;
  const c = "third" satisfies string;
  const d = "fourth"!;
</script>

{#each [1, 2] as item}
  <p class={a}>{item}</p>
  <b class={b}>{item}</b>
  <i class={c}>{item}</i>
  <u class={d}>{item}</u>
{/each}

<style>
  .primary {
    color: red;
  }

  .second {
    color: red;
  }

  .third {
    color: red;
  }

  .fourth {
    color: red;
  }
</style>

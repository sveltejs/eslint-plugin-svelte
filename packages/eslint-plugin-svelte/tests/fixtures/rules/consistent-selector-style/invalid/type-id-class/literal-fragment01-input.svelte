<script>
  const suffix = "-primary";
</script>

{#each [1, 2] as item}
  <p class="btn{suffix}">{item}</p>
{/each}
<b id="msg{suffix}">Message</b>

<style>
  .btn-primary {
    color: red;
  }

  #msg-primary {
    color: red;
  }
</style>

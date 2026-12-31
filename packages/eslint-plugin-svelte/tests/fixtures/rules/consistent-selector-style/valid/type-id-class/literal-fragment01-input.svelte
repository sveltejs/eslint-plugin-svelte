<script>
  export let items = [];
  export let suffix = "-primary";
</script>

<!-- `btn` and `msg` are not complete -->
{#each items as item}
  <p class="btn{suffix}">{item}</p>
{/each}
<b id="msg{suffix}">Hello</b>

<style>
  .btn {
    color: red;
  }

  .btn-primary {
    color: red;
  }

  #msg {
    color: red;
  }

  #msg-primary {
    color: red;
  }
</style>

<script>
  export let suffix = "-primary";
</script>

<!-- `btn` and `msg` are not complete -->
<p class="btn{suffix}">Text</p>

<b id="msg{suffix}">Text</b>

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

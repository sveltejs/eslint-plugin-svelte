<!-- HTML attribute names are not case-sensitive, but the values are -->
<p CLASS="Empty" Id="Message">Heading</p>
<b class="empty">Bold</b>
<svelte:element this="B" class="empty">Bold</svelte:element>

<style>
  .Empty {
    color: red;
  }

  .empty {
    color: red;
  }

  #Message {
    color: red;
  }
</style>

<script lang="ts">
  import Button from '#lib/components/ui/Button.svelte';
  import TextArea from '#lib/components/ui/TextArea.svelte';
  import TextField from '#lib/components/ui/TextField.svelte';

  type Values = {
    title: string;
    description: string;
    stack: string;
    capacity: string;
    percent: string;
  };

  interface Props {
    // Named action of the page: '?/add' or '?/update'.
    action: string;
    submitLabel: string;
    initial?: Values;
    errors?: Partial<Record<keyof Values, string[]>>;
    taskId?: string;
  }

  let { action, submitLabel, initial, errors, taskId }: Props = $props();

  let title = $state('');
  let description = $state('');
  let stack = $state('');
  let capacity = $state('');
  let percent = $state('');

  // Page data is replaced every few seconds (see live-data.ts) and `initial` comes in as a new
  // object each time. Strings keep the fields from being reset while the values stay the same.
  const initialTitle = $derived(initial?.title ?? '');
  const initialDescription = $derived(initial?.description ?? '');
  const initialStack = $derived(initial?.stack ?? '');
  const initialCapacity = $derived(initial?.capacity ?? '');
  const initialPercent = $derived(initial?.percent ?? '');

  $effect(() => {
    title = initialTitle;
    description = initialDescription;
    stack = initialStack;
    capacity = initialCapacity;
    percent = initialPercent;
  });
</script>

<form method="POST" {action} class="flex flex-col gap-4">
  {#if taskId}
    <input type="hidden" name="taskId" value={taskId} />
  {/if}

  <TextField
    label="Título da tarefa"
    name="title"
    bind:value={title}
    maxlength={100}
    required
    error={errors?.title?.[0]}
  />

  <TextArea
    label="Descrição"
    name="description"
    bind:value={description}
    maxlength={1000}
    required
    rows={3}
    hint="O trabalho que esta tarefa envolve."
    error={errors?.description?.[0]}
  />

  <TextField
    label="Stack"
    name="stack"
    bind:value={stack}
    maxlength={200}
    required
    hint="Tecnologias ou ferramentas, por exemplo: Node, PostgreSQL."
    error={errors?.stack?.[0]}
  />

  <div class="grid gap-4 sm:grid-cols-2">
    <TextField
      label="Capacidade máxima"
      name="capacity"
      type="number"
      inputmode="numeric"
      min={1}
      max={1000}
      step={1}
      bind:value={capacity}
      required
      hint="Máximo de participantes."
      error={errors?.capacity?.[0]}
    />

    <TextField
      label="Percentual (%)"
      name="percent"
      type="number"
      inputmode="numeric"
      min={1}
      max={100}
      step={1}
      bind:value={percent}
      required
      hint="Parcela da divisão de lucros futuros."
      error={errors?.percent?.[0]}
    />
  </div>

  <div class="flex justify-end">
    <Button type="submit">{submitLabel}</Button>
  </div>
</form>

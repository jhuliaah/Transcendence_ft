<script lang="ts">
  type Tone = 'navy' | 'gold' | 'green' | 'red' | 'blue';

  interface Props {
    value: number;
    label: string;
    tone?: Tone;
    showValue?: boolean;
    class?: string;
  }

  let { value, label, tone = 'gold', showValue = false, class: className }: Props = $props();

  const tones: Record<Tone, string> = {
    navy: 'bg-navy-900',
    gold: 'bg-gold-500',
    green: 'bg-green-500',
    red: 'bg-red-500',
    blue: 'bg-blue-500'
  };

  const percent = $derived(Math.round(Math.min(100, Math.max(0, value))));
</script>

<div class={['flex flex-col gap-1.5', className]}>
  {#if showValue}
    <div class="flex justify-between text-meta text-gray-600">
      <span>{label}</span>
      <span class="font-bold">{percent}%</span>
    </div>
  {/if}
  <div
    role="progressbar"
    aria-label={label}
    aria-valuenow={percent}
    aria-valuemin={0}
    aria-valuemax={100}
    class="h-2 w-full overflow-hidden rounded-[4px] bg-surface-2"
  >
    <div
      class={['h-full rounded-[4px] transition-[width]', tones[tone]]}
      style="width: {percent}%"
    ></div>
  </div>
</div>

<script lang="ts">
  import type { Participation } from '#lib/types/community.ts';

  let { participation }: { participation: Participation } = $props();

  const roleLabels = {
    OWNER: 'Proprietário',
    ADMIN: 'Administrador',
    MEMBER: 'Membro'
  } as const;

  const label = $derived.by(() => {
    switch (participation.status) {
      case 'MEMBER':
        return roleLabels[participation.role];
      case 'PENDING_REQUEST':
        return 'Pedido pendente';
      case 'INVITED':
        return 'Convidado';
      case 'REJECTED':
        return 'Pedido recusado';
      case 'REMOVED':
        return 'Removido';
      case 'NONE':
        return null;
    }
  });

  const colors = $derived(
    participation.status === 'MEMBER'
      ? 'bg-green-50 text-green-700'
      : participation.status === 'INVITED'
        ? 'bg-blue-50 text-blue-800'
        : participation.status === 'PENDING_REQUEST'
          ? 'bg-gold-50 text-gold-700'
          : 'bg-red-50 text-red-700'
  );
</script>

{#if label}
  <span class="rounded-full px-3 py-1 text-xs font-bold {colors}">{label}</span>
{/if}

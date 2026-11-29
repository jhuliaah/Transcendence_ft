<script lang="ts">
  import { goto } from '$app/navigation';
  import { resolve } from '$app/paths';

  type CommunityMember = {
    id: string;
    name: string | null;
    avatarUrl: string | null;
    role: 'OWNER' | 'ADMIN' | 'MEMBER';
    joinedAt: Date | null;
  };

  let { members }: { members: CommunityMember[] } = $props();

  const roleLabels = {
    OWNER: 'Proprietário',
    ADMIN: 'Administrador',
    MEMBER: 'Membro'
  };

  function getInitial(name: string | null): string {
    return (name || '?').charAt(0).toUpperCase();
  }

  function formatJoinedAt(date: Date | null): string {
    if (!date) return 'Data não disponível';

    return new Intl.DateTimeFormat('pt-BR', {
      day: '2-digit',
      month: 'long',
      year: 'numeric'
    }).format(new Date(date));
  }
</script>

<section class="members-section" aria-labelledby="members-title">
  <header class="section-header">
    <h2 id="members-title">Participantes</h2>
    <span class="member-count">{members.length}</span>
  </header>

  {#if members.length > 0}
    <div class="members-list">
      {#each members as member (member.id)}
        {@const displayName = member.name || 'Usuário'}
        <article class="member-card">
          <button
            type="button"
            class="member-link"
            onclick={() => goto(resolve('/perfil'))}
            aria-label="Ver perfil de {displayName}"
          >
            {#if member.avatarUrl}
              <img class="avatar" src={member.avatarUrl} alt="" />
            {:else}
              <span class="avatar avatar-fallback" aria-hidden="true">
                {getInitial(member.name)}
              </span>
            {/if}

            <span class="member-info">
              <span class="member-name">{displayName}</span>
              <span class="member-date">
                Entrou em {formatJoinedAt(member.joinedAt)}
              </span>
            </span>

            <span class="role-badge role-{member.role.toLowerCase()}">
              {roleLabels[member.role]}
            </span>
          </button>
        </article>
      {/each}
    </div>
  {:else}
    <p class="empty-state">Nenhum participante encontrado.</p>
  {/if}
</section>

<style>
  .members-section {
    display: flex;
    flex-direction: column;
    gap: 12px;
  }

  .section-header {
    display: flex;
    align-items: center;
    justify-content: space-between;
  }

  .section-header h2 {
    margin: 0;
    color: #001a32;
    font-size: 18px;
    font-weight: 800;
  }

  .member-count {
    display: flex;
    align-items: center;
    justify-content: center;
    min-width: 28px;
    height: 28px;
    padding: 0 8px;
    border-radius: 14px;
    background: #001a32;
    color: #f9edd7;
    font-size: 13px;
    font-weight: 800;
  }

  .members-list {
    display: flex;
    flex-direction: column;
    overflow: hidden;
    border-radius: 16px;
    background: #fffbfc;
  }

  .member-card {
    border-bottom: 1px solid rgb(0 26 50 / 8%);
  }

  .member-card:last-child {
    border-bottom: none;
  }

  .member-link {
    display: flex;
    width: 100%;
    align-items: center;
    gap: 12px;
    padding: 14px 16px;
    border: 0;
    background: transparent;
    color: inherit;
    text-align: left;
    text-decoration: none;
    cursor: pointer;
    transition: background-color 0.2s ease;
  }

  .member-link:hover {
    background: #fff8e8;
  }

  .member-link:focus-visible {
    outline: 2px solid #3d78d9;
    outline-offset: -2px;
  }

  .avatar {
    width: 44px;
    height: 44px;
    flex-shrink: 0;
    border: 2px solid #cf9612;
    border-radius: 50%;
    object-fit: cover;
  }

  .avatar-fallback {
    display: flex;
    align-items: center;
    justify-content: center;
    background: #001a32;
    color: #cf9612;
    font-size: 18px;
    font-weight: 800;
  }

  .member-info {
    display: flex;
    flex: 1;
    min-width: 0;
    flex-direction: column;
    gap: 3px;
  }

  .member-name {
    overflow: hidden;
    color: #001a32;
    font-size: 14px;
    font-weight: 800;
    text-overflow: ellipsis;
    white-space: nowrap;
  }

  .member-date {
    color: #4a5c6e;
    font-size: 12px;
  }

  .role-badge {
    flex-shrink: 0;
    padding: 4px 8px;
    border-radius: 6px;
    font-size: 10px;
    font-weight: 800;
  }

  .role-owner {
    background: #fff0c2;
    color: #8e6207;
  }

  .role-admin {
    background: #e8f1fd;
    color: #224484;
  }

  .role-member {
    background: #edf1f7;
    color: #515151;
  }

  .empty-state {
    margin: 0;
    padding: 20px 16px;
    border-radius: 16px;
    background: #fffbfc;
    color: #4a5c6e;
    font-size: 14px;
    text-align: center;
  }
</style>

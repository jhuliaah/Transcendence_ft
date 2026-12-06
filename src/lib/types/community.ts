export type CommunityRole = 'OWNER' | 'ADMIN' | 'MEMBER';

/**
 * Como a pessoa que está vendo a página se relaciona com a comunidade.
 * - NONE: sem vínculo (ou visitante sem login).
 * - MEMBER: participa (role diz se é dona, admin ou membro).
 * - PENDING_REQUEST: pediu para entrar e aguarda aprovação.
 * - INVITED: tem um convite pendente e ainda válido.
 * - REJECTED: o pedido para entrar foi recusado.
 * - REMOVED: foi removido da comunidade.
 */
export type Participation =
  | { status: 'NONE' }
  | { status: 'MEMBER'; role: CommunityRole }
  | { status: 'PENDING_REQUEST' }
  | { status: 'INVITED' }
  | { status: 'REJECTED' }
  | { status: 'REMOVED' };

export type CommunityListItem = {
  id: string;
  name: string;
  description: string | null;
  memberCount: number;
  participation: Participation;
};

export type CommunityDetails = CommunityListItem & {
  visibility: 'PUBLIC' | 'PRIVATE';
  joinPolicy: 'OPEN' | 'APPROVAL';
  ownerName: string | null;
  createdAt: Date;
};

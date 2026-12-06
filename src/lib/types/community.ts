export type CommunityRole = 'OWNER' | 'ADMIN' | 'MEMBER';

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

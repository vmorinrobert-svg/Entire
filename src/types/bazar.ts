export type AppPageScreen =
  | 'home'
  | 'bazar'
  | 'publish'
  | 'competition'
  | 'profile'
  | 'studio'
  | 'tool_text_to_voice'
  | 'tool_ai_golpo'
  | 'tool_record_voice'
  | 'tool_story_to_video'
  | 'tool_edit_audio'
  | 'tool_choose_voice'
  | 'tool_my_projects'
  | 'tool_downloads';

export interface BazarCommentItem {
  id: string;
  author: string;
  text: string;
  createdAt: string;
}

export interface BazarBuyerItem {
  buyerName: string;
  buyerPhone: string;
  trxId: string;
  amountBdt: number;
  boughtAt: string;
}

export interface BazarVideoItem {
  id: string;
  title: string;
  category: string;
  description: string;
  accessType: 'free' | 'paid';
  priceBdt: number;
  creatorShareBdt: number;
  platformFeeBdt: number;
  creatorName: string;
  creatorHandle: string;
  creatorAvatarUrl?: string;
  videoUrl: string;
  thumbnailUrl?: string;
  durationLabel?: string;
  publicListing: boolean;
  allowComments: boolean;
  publishTrxId?: string;
  likes: number;
  saves: number;
  shares: number;
  views: number;
  comments: BazarCommentItem[];
  buyers: BazarBuyerItem[];
  createdAt: string;
}

export interface CompetitionEntryItem {
  id: string;
  title: string;
  creatorName: string;
  creatorHandle: string;
  videoUrl: string;
  thumbnailUrl?: string;
  durationLabel: string;
  views: number;
  votes: number;
  createdAt: string;
}

export interface CreatorNotification {
  id: string;
  text: string;
  createdAt: string;
  read: boolean;
}

export interface CreatorWithdrawal {
  id: string;
  method: 'bKash' | 'নগদ' | 'ব্যাংক';
  accountNumber: string;
  amountBdt: number;
  status: 'pending' | 'completed';
  createdAt: string;
}

export interface CreatorProfileState {
  name: string;
  phone: string;
  handle: string;
  avatarUrl: string;
  isPro: boolean;
  balanceBdt: number;
  todayEarningsBdt: number;
  todayEarningsDate: string;
  referralCount: number;
  bkashNumber: string;
  notifications: CreatorNotification[];
  withdrawals: CreatorWithdrawal[];
}

export interface UnifiedAppState {
  bazarItems: BazarVideoItem[];
  competitionEntries: CompetitionEntryItem[];
  competitionEndsAtIso: string;
  profile: CreatorProfileState;
}

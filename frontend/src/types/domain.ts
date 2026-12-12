export type AcademicYear =
  | '1st Year'
  | '2nd Year'
  | '3rd Year'
  | '4th Year'
  | '5th Year'
  | 'Postgraduate';

export type ListingCondition = 'new' | 'like_new' | 'good' | 'fair';
export type ListingStatus = 'available' | 'sold';
export type ModerationStatus = 'visible' | 'removed';
export type ProfileStatus = 'active' | 'suspended' | 'deactivated';

export type ReportTargetType = 'listing' | 'user' | 'conversation';
export type ReportStatus = 'open' | 'resolved' | 'dismissed';
export type ReportReason =
  | 'Spam'
  | 'Prohibited item'
  | 'Misleading or fake'
  | 'Harassment'
  | 'Scam attempt'
  | 'Inappropriate content'
  | 'Other';

export interface Profile {
  id: string;
  full_name: string;
  department: string;
  academic_year: AcademicYear;
  avatar_url: string | null;
  expected_graduation_year: number;
  reverify_required: boolean;
  is_admin: boolean;
  status: ProfileStatus;
  suspended_reason?: string | null;
  created_at: string;
  updated_at?: string;
}

export interface Category {
  id: string;
  name: string;
  slug: string;
  sort_order: number;
}

export interface ListingImage {
  id: string;
  listing_id: string;
  storage_path: string;
  thumb_path: string | null;
  position: number;
  url?: string;
  thumb_url?: string;
}

export interface Listing {
  id: string;
  seller_id: string;
  category_id: string;
  category_name: string;
  category_slug: string;
  title: string;
  description: string;
  price_inr: number;
  condition: ListingCondition;
  status: ListingStatus;
  moderation_status?: ModerationStatus;
  removed_reason?: string | null;
  deleted_at?: string | null;
  expires_at?: string;
  created_at: string;
  updated_at: string;
  seller_name: string;
  seller_department: string;
  seller_academic_year: AcademicYear;
  seller_avatar_url: string | null;
  meetup_spot?: string | null;
  cover_storage_path?: string | null;
  cover_thumb_path?: string | null;
  images?: ListingImage[];
  conversation_count?: number;
}

export interface Conversation {
  id: string;
  listing_id: string;
  buyer_id: string;
  seller_id: string;
  last_message_at: string | null;
  last_message_preview: string | null;
  buyer_last_read_at: string;
  seller_last_read_at: string;
  created_at: string;
  listing?: {
    id: string;
    title: string;
    price_inr: number;
    status: ListingStatus;
    moderation_status: ModerationStatus;
    deleted_at: string | null;
    cover_url?: string | null;
  };
  other_user?: {
    id: string;
    full_name: string;
    department: string;
    academic_year: AcademicYear;
    avatar_url: string | null;
    status: ProfileStatus;
  };
  unread_count?: number;
}

export interface Message {
  id: string;
  conversation_id: string;
  sender_id: string;
  body: string;
  created_at: string;
  local_status?: 'sending' | 'sent' | 'failed';
  client_id?: string;
}

export interface Report {
  id: string;
  reporter_id: string;
  target_type: ReportTargetType;
  target_id: string;
  reason: ReportReason;
  notes: string;
  status: ReportStatus;
  resolved_by: string | null;
  resolution_notes: string | null;
  created_at: string;
  resolved_at: string | null;
  reporter?: {
    id: string;
    full_name: string;
    department: string;
    academic_year: AcademicYear;
  };
}

export interface NotificationItem {
  id: string;
  user_id: string;
  type: string;
  title: string;
  body: string;
  link: string | null;
  read_at: string | null;
  created_at: string;
}

export interface AdminStats {
  total_users: number;
  active_listings: number;
  open_reports: number;
  suspended_users: number;
}

export interface AuditLogEntry {
  id: string;
  admin_id: string;
  action: string;
  target_type: string;
  target_id: string;
  reason: string | null;
  metadata: Record<string, unknown>;
  created_at: string;
  admin?: { id: string; full_name: string };
}

export const CATEGORIES_SEED: Category[] = [
  { id: 'cat-1', name: 'Hostel Essentials', slug: 'hostel-essentials', sort_order: 1 },
  { id: 'cat-2', name: 'Engineering Drawing Kits', slug: 'engineering-drawing-kits', sort_order: 2 },
  { id: 'cat-3', name: 'Lab Essentials', slug: 'lab-essentials', sort_order: 3 },
  { id: 'cat-4', name: 'Books & Academic Materials', slug: 'books-academic-materials', sort_order: 4 },
  { id: 'cat-5', name: 'Electronics', slug: 'electronics', sort_order: 5 },
  { id: 'cat-6', name: 'Furniture', slug: 'furniture', sort_order: 6 },
  { id: 'cat-7', name: 'Cycles', slug: 'cycles', sort_order: 7 },
  { id: 'cat-8', name: 'Miscellaneous', slug: 'miscellaneous', sort_order: 8 },
];

export const DEPARTMENTS = [
  'Computer Science & Engineering',
  'Electronics & Communication Engineering',
  'Electrical Engineering',
  'Mechanical Engineering',
  'Chemical Engineering',
  'Civil Engineering',
  'Information Technology',
  'Biotechnology',
  'Applied Electronics & Instrumentation',
  'Food Technology',
  'MCA / MBA / M.Tech',
];

export const ACADEMIC_YEARS: AcademicYear[] = [
  '1st Year',
  '2nd Year',
  '3rd Year',
  '4th Year',
  '5th Year',
  'Postgraduate',
];

export const CONDITIONS: { value: ListingCondition; label: string }[] = [
  { value: 'new', label: 'New' },
  { value: 'like_new', label: 'Like New' },
  { value: 'good', label: 'Good' },
  { value: 'fair', label: 'Fair' },
];

export const REPORT_REASONS: ReportReason[] = [
  'Spam',
  'Prohibited item',
  'Misleading or fake',
  'Harassment',
  'Scam attempt',
  'Inappropriate content',
  'Other',
];

export const PROHIBITED_ITEMS = [
  'Weapons, sharp blades, or explosives',
  'Alcohol, drugs, tobacco, or vaping products',
  'Stolen goods or counterfeit items',
  'Adult content or live animals',
  'Anything illegal under Indian law or college hostel rules',
];

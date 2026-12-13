import {
  CATEGORIES_SEED,
  type AdminStats,
  type AuditLogEntry,
  type Conversation,
  type Listing,
  type ListingCondition,
  type Message,
  type NotificationItem,
  type Profile,
  type Report,
  type ReportReason,
  type ReportTargetType,
} from '../types/domain';

interface DemoState {
  currentUserId: string | null;
  pendingEmail: string | null;
  profiles: Profile[];
  listings: Listing[];
  conversations: Conversation[];
  messages: Message[];
  saved: Record<string, string[]>; // userId -> listingId[]
  reports: Report[];
  auditLogs: AuditLogEntry[];
  notifications: NotificationItem[];
}

export const DEMO_STORAGE_KEY = 'unitrade_demo_state_v2';

function createInitialDemoState(): DemoState {
  const now = Date.now();
  const h = (hrs: number) => new Date(now - hrs * 3600_000).toISOString();
  const m = (mins: number) => new Date(now - mins * 60_000).toISOString();

  const profiles: Profile[] = [
    {
      id: 'demo-student-1',
      full_name: 'Meera Joshi',
      department: 'Computer Science & Engineering',
      academic_year: '2nd Year',
      avatar_url: null,
      expected_graduation_year: 2029,
      reverify_required: false,
      is_admin: true,
      status: 'active',
      created_at: h(720),
    },
    {
      id: 'demo-seller-aarav',
      full_name: 'Aarav Mehta',
      department: 'Mechanical Engineering',
      academic_year: '2nd Year',
      avatar_url: null,
      expected_graduation_year: 2029,
      reverify_required: false,
      is_admin: false,
      status: 'active',
      created_at: h(900),
    },
    {
      id: 'demo-seller-nisha',
      full_name: 'Nisha Rao',
      department: 'Electronics & Communication Engineering',
      academic_year: '3rd Year',
      avatar_url: null,
      expected_graduation_year: 2028,
      reverify_required: false,
      is_admin: false,
      status: 'active',
      created_at: h(1000),
    },
    {
      id: 'demo-seller-dev',
      full_name: 'Dev Shah',
      department: 'Electrical Engineering',
      academic_year: '4th Year',
      avatar_url: null,
      expected_graduation_year: 2027,
      reverify_required: false,
      is_admin: false,
      status: 'active',
      created_at: h(850),
    },
    {
      id: 'demo-seller-ananya',
      full_name: 'Ananya Sen',
      department: 'Chemical Engineering',
      academic_year: '3rd Year',
      avatar_url: null,
      expected_graduation_year: 2028,
      reverify_required: false,
      is_admin: false,
      status: 'active',
      created_at: h(820),
    },
    {
      id: 'demo-test-buyer',
      full_name: 'Test Buyer',
      department: 'Electronics & Communication Engineering',
      academic_year: '1st Year',
      avatar_url: null,
      expected_graduation_year: 2030,
      reverify_required: false,
      is_admin: false,
      status: 'active',
      created_at: h(500),
    },
  ];

  const listings: Listing[] = [
    {
      id: 'list-1',
      seller_id: 'demo-seller-aarav',
      category_id: 'cat-2',
      category_name: 'Engineering Drawing Kits',
      category_slug: 'engineering-drawing-kits',
      title: 'Engineering Drawing Kit',
      description:
        'Complete drafting set with a compass, divider, set squares and spare leads. Used for one semester; the case has a few scuffs, but everything works.',
      price_inr: 450,
      condition: 'good',
      meetup_spot: 'Mechanical Block',
      status: 'available',
      moderation_status: 'visible',
      deleted_at: null,
      expires_at: new Date(now + 80 * 86400_000).toISOString(),
      created_at: h(1),
      updated_at: h(1),
      seller_name: 'Aarav Mehta',
      seller_department: 'Mechanical Engineering',
      seller_academic_year: '2nd Year',
      seller_avatar_url: null,
      cover_storage_path: '/demo/drawing-kit.webp',
      cover_thumb_path: '/demo/drawing-kit-thumb.webp',
      images: [
        {
          id: 'img-1',
          listing_id: 'list-1',
          storage_path: '/demo/drawing-kit.webp',
          thumb_path: '/demo/drawing-kit-thumb.webp',
          position: 0,
        },
      ],
    },
    {
      id: 'list-2',
      seller_id: 'demo-seller-nisha',
      category_id: 'cat-5',
      category_name: 'Electronics',
      category_slug: 'electronics',
      title: 'Casio fx-991ES Plus',
      description:
        'Scientific calculator allowed in all semester exams. Solar + battery working cleanly, crisp display with zero scratches.',
      price_inr: 750,
      condition: 'like_new',
      meetup_spot: 'Central Library',
      status: 'available',
      moderation_status: 'visible',
      deleted_at: null,
      expires_at: new Date(now + 85 * 86400_000).toISOString(),
      created_at: h(2),
      updated_at: h(2),
      seller_name: 'Nisha Rao',
      seller_department: 'Electronics & Communication Engineering',
      seller_academic_year: '3rd Year',
      seller_avatar_url: null,
      cover_storage_path: '/demo/calculator.webp',
      cover_thumb_path: '/demo/calculator.webp',
      images: [
        {
          id: 'img-2',
          listing_id: 'list-2',
          storage_path: '/demo/calculator.webp',
          thumb_path: '/demo/calculator.webp',
          position: 0,
        },
      ],
    },
    {
      id: 'list-3',
      seller_id: 'demo-seller-dev',
      category_id: 'cat-4',
      category_name: 'Books & Academic Materials',
      category_slug: 'books-academic-materials',
      title: 'Engineering Mathematics I',
      description:
        'Clean hardcover textbook with intact binding and minimal pencil notes. Great for 1st and 2nd semester exams.',
      price_inr: 280,
      condition: 'good',
      meetup_spot: 'Academic Block',
      status: 'available',
      moderation_status: 'visible',
      deleted_at: null,
      expires_at: new Date(now + 75 * 86400_000).toISOString(),
      created_at: h(3),
      updated_at: h(3),
      seller_name: 'Dev Shah',
      seller_department: 'Electrical Engineering',
      seller_academic_year: '4th Year',
      seller_avatar_url: null,
      cover_storage_path: '/demo/math-book.webp',
      cover_thumb_path: '/demo/math-book.webp',
      images: [
        {
          id: 'img-3',
          listing_id: 'list-3',
          storage_path: '/demo/math-book.webp',
          thumb_path: '/demo/math-book.webp',
          position: 0,
        },
      ],
    },
    {
      id: 'list-4',
      seller_id: 'demo-seller-nisha',
      category_id: 'cat-5',
      category_name: 'Electronics',
      category_slug: 'electronics',
      title: 'Arduino Uno Starter Kit',
      description:
        'Includes Arduino Uno board, 400-point breadboard, and male-to-male jumper wire ribbon. Tested and working cleanly.',
      price_inr: 850,
      condition: 'like_new',
      meetup_spot: 'Electronics Lab',
      status: 'available',
      moderation_status: 'visible',
      deleted_at: null,
      expires_at: new Date(now + 60 * 86400_000).toISOString(),
      created_at: h(4),
      updated_at: h(4),
      seller_name: 'Nisha Rao',
      seller_department: 'Electronics & Communication Engineering',
      seller_academic_year: '3rd Year',
      seller_avatar_url: null,
      cover_storage_path: '/demo/arduino-kit.webp',
      cover_thumb_path: '/demo/arduino-kit.webp',
      images: [
        {
          id: 'img-4',
          listing_id: 'list-4',
          storage_path: '/demo/arduino-kit.webp',
          thumb_path: '/demo/arduino-kit.webp',
          position: 0,
        },
      ],
    },
    {
      id: 'list-5',
      seller_id: 'demo-seller-ananya',
      category_id: 'cat-3',
      category_name: 'Lab Essentials',
      category_slug: 'lab-essentials',
      title: 'Lab Coat · Size M',
      description:
        'Full-sleeve 100% cotton chemistry & workshop coat with two front pockets. Freshly washed, no stains.',
      price_inr: 300,
      condition: 'good',
      meetup_spot: 'Science Block',
      status: 'available',
      moderation_status: 'visible',
      deleted_at: null,
      expires_at: new Date(now + 70 * 86400_000).toISOString(),
      created_at: h(5),
      updated_at: h(5),
      seller_name: 'Ananya Sen',
      seller_department: 'Chemical Engineering',
      seller_academic_year: '3rd Year',
      seller_avatar_url: null,
      cover_storage_path: '/demo/lab-coat.webp',
      cover_thumb_path: '/demo/lab-coat.webp',
      images: [
        {
          id: 'img-5',
          listing_id: 'list-5',
          storage_path: '/demo/lab-coat.webp',
          thumb_path: '/demo/lab-coat.webp',
          position: 0,
        },
      ],
    },
    {
      id: 'list-6',
      seller_id: 'demo-seller-dev',
      category_id: 'cat-1',
      category_name: 'Hostel Essentials',
      category_slug: 'hostel-essentials',
      title: 'Adjustable Study Lamp',
      description:
        'Matte black articulated desk lamp with sturdy weighted base and long cord. Warm LED bulb included.',
      price_inr: 400,
      condition: 'good',
      meetup_spot: 'Hostel C',
      status: 'available',
      moderation_status: 'visible',
      deleted_at: null,
      expires_at: new Date(now + 82 * 86400_000).toISOString(),
      created_at: h(6),
      updated_at: h(6),
      seller_name: 'Dev Shah',
      seller_department: 'Electrical Engineering',
      seller_academic_year: '4th Year',
      seller_avatar_url: null,
      cover_storage_path: '/demo/study-lamp.webp',
      cover_thumb_path: '/demo/study-lamp.webp',
      images: [
        {
          id: 'img-6',
          listing_id: 'list-6',
          storage_path: '/demo/study-lamp.webp',
          thumb_path: '/demo/study-lamp.webp',
          position: 0,
        },
      ],
    },
    {
      id: 'list-7',
      seller_id: 'demo-seller-nisha',
      category_id: 'cat-5',
      category_name: 'Electronics',
      category_slug: 'electronics',
      title: 'Scientific Calculator Case',
      description:
        'Shockproof zippered EVA travel pouch that fits Casio fx-991ES/EX and small stationery cleanly.',
      price_inr: 120,
      condition: 'like_new',
      meetup_spot: 'Central Library',
      status: 'available',
      moderation_status: 'visible',
      deleted_at: null,
      expires_at: new Date(now + 88 * 86400_000).toISOString(),
      created_at: h(7),
      updated_at: h(7),
      seller_name: 'Nisha Rao',
      seller_department: 'Electronics & Communication Engineering',
      seller_academic_year: '3rd Year',
      seller_avatar_url: null,
      cover_storage_path: '/demo/calc-case.webp',
      cover_thumb_path: '/demo/calc-case.webp',
      images: [
        {
          id: 'img-7',
          listing_id: 'list-7',
          storage_path: '/demo/calc-case.webp',
          thumb_path: '/demo/calc-case.webp',
          position: 0,
        },
      ],
    },
    {
      id: 'list-8',
      seller_id: 'demo-seller-aarav',
      category_id: 'cat-2',
      category_name: 'Engineering Drawing Kits',
      category_slug: 'engineering-drawing-kits',
      title: 'A4 Drawing Board',
      description:
        'Smooth wooden drafting board with parallel-bar side guides. Solid condition for engineering graphics labs.',
      price_inr: 350,
      condition: 'good',
      meetup_spot: 'Design Studio',
      status: 'available',
      moderation_status: 'visible',
      deleted_at: null,
      expires_at: new Date(now + 88 * 86400_000).toISOString(),
      created_at: h(8),
      updated_at: h(8),
      seller_name: 'Aarav Mehta',
      seller_department: 'Mechanical Engineering',
      seller_academic_year: '2nd Year',
      seller_avatar_url: null,
      cover_storage_path: '/demo/drawing-board.webp',
      cover_thumb_path: '/demo/drawing-board.webp',
      images: [
        {
          id: 'img-8',
          listing_id: 'list-8',
          storage_path: '/demo/drawing-board.webp',
          thumb_path: '/demo/drawing-board.webp',
          position: 0,
        },
      ],
    },
  ];

  const conversations: Conversation[] = [
    {
      id: 'convo-1',
      listing_id: 'list-1',
      buyer_id: 'demo-student-1',
      seller_id: 'demo-seller-aarav',
      last_message_at: m(2),
      last_message_preview: 'Tomorrow at 4 works for me.',
      buyer_last_read_at: m(1),
      seller_last_read_at: m(2),
      created_at: h(2),
    },
    {
      id: 'convo-2',
      listing_id: 'list-2',
      buyer_id: 'demo-student-1',
      seller_id: 'demo-seller-nisha',
      last_message_at: h(1),
      last_message_preview: 'Yes, the calculator is available.',
      buyer_last_read_at: h(0.5),
      seller_last_read_at: h(1),
      created_at: h(3),
    },
    {
      id: 'convo-3',
      listing_id: 'list-3',
      buyer_id: 'demo-student-1',
      seller_id: 'demo-seller-dev',
      last_message_at: h(48),
      last_message_preview: 'Thanks for the quick pickup!',
      buyer_last_read_at: h(40),
      seller_last_read_at: h(48),
      created_at: h(50),
    },
  ];

  const messages: Message[] = [
    {
      id: 'msg-1',
      conversation_id: 'convo-1',
      sender_id: 'demo-student-1',
      body: 'Hi! Is the drawing kit still available?',
      created_at: m(15),
    },
    {
      id: 'msg-2',
      conversation_id: 'convo-1',
      sender_id: 'demo-seller-aarav',
      body: 'Yes! Would tomorrow at 4 PM near the library work?',
      created_at: m(12),
    },
    {
      id: 'msg-3',
      conversation_id: 'convo-1',
      sender_id: 'demo-student-1',
      body: "Sounds good. Let's meet at the main entrance.",
      created_at: m(8),
    },
    {
      id: 'msg-4',
      conversation_id: 'convo-1',
      sender_id: 'demo-seller-aarav',
      body: 'Tomorrow at 4 works for me. See you there!',
      created_at: m(4),
    },
    {
      id: 'msg-5',
      conversation_id: 'convo-1',
      sender_id: 'demo-seller-aarav',
      body: '[MEETUP] Tomorrow, 4:00 PM · Central Library, main entrance',
      created_at: m(2),
    },
    {
      id: 'msg-6',
      conversation_id: 'convo-2',
      sender_id: 'demo-student-1',
      body: 'Hi Nisha, is the Casio fx-991ES Plus still up for grabs?',
      created_at: h(1.5),
    },
    {
      id: 'msg-7',
      conversation_id: 'convo-2',
      sender_id: 'demo-seller-nisha',
      body: 'Yes, the calculator is available.',
      created_at: h(1),
    },
    {
      id: 'msg-8',
      conversation_id: 'convo-3',
      sender_id: 'demo-seller-dev',
      body: 'Thanks for the quick pickup!',
      created_at: h(48),
    },
  ];

  return {
    currentUserId: null,
    pendingEmail: null,
    profiles,
    listings,
    conversations,
    messages,
    saved: { 'demo-student-1': ['list-5'] },
    reports: [
      {
        id: 'rep-demo-1',
        reporter_id: 'demo-seller-dev',
        target_type: 'listing',
        target_id: 'list-4',
        reason: 'Misleading or fake',
        notes: 'Verify if jumper wires are included.',
        status: 'open',
        resolved_by: null,
        resolution_notes: null,
        created_at: h(4),
        resolved_at: null,
      },
    ],
    auditLogs: [],
    notifications: [],
  };
}

export function loadDemoState(): DemoState {
  try {
    const raw = localStorage.getItem(DEMO_STORAGE_KEY);
    if (!raw) {
      const init = createInitialDemoState();
      localStorage.setItem(DEMO_STORAGE_KEY, JSON.stringify(init));
      return init;
    }
    return JSON.parse(raw) as DemoState;
  } catch {
    return createInitialDemoState();
  }
}

export function saveDemoState(state: DemoState): void {
  localStorage.setItem(DEMO_STORAGE_KEY, JSON.stringify(state));
}

export function resetDemoState(): void {
  const init = createInitialDemoState();
  saveDemoState(init);
}

export const demoCategories = CATEGORIES_SEED;

export function demoComputeAdminStats(state: DemoState): AdminStats {
  return {
    total_users: state.profiles.length,
    active_listings: state.listings.filter(
      (l) => l.status === 'available' && l.moderation_status === 'visible' && !l.deleted_at
    ).length,
    open_reports: state.reports.filter((r) => r.status === 'open').length,
    suspended_users: state.profiles.filter((p) => p.status === 'suspended').length,
  };
}

export function demoReportCreate(
  state: DemoState,
  reporterId: string,
  targetType: ReportTargetType,
  targetId: string,
  reason: ReportReason,
  notes: string
): Report {
  const duplicate = state.reports.find(
    (r) =>
      r.reporter_id === reporterId &&
      r.target_type === targetType &&
      r.target_id === targetId &&
      r.status === 'open'
  );
  if (duplicate) {
    throw new Error('You already have an open report for this item.');
  }
  const rep: Report = {
    id: `rep-${Date.now()}`,
    reporter_id: reporterId,
    target_type: targetType,
    target_id: targetId,
    reason,
    notes,
    status: 'open',
    resolved_by: null,
    resolution_notes: null,
    created_at: new Date().toISOString(),
    resolved_at: null,
  };
  state.reports.unshift(rep);
  saveDemoState(state);
  return rep;
}

export function demoFilterListings(
  state: DemoState,
  params: {
    query?: string;
    categorySlug?: string;
    condition?: ListingCondition | '';
    minPrice?: number;
    maxPrice?: number;
    sort?: 'newest' | 'price_asc' | 'price_desc' | 'relevance';
    page?: number;
    pageSize?: number;
  }
): { items: Listing[]; total: number } {
  const q = (params.query || '').trim().toLowerCase();
  const activeSellerIds = new Set(
    state.profiles.filter((p) => p.status === 'active').map((p) => p.id)
  );

  let items = state.listings.filter(
    (l) =>
      l.status === 'available' &&
      l.moderation_status === 'visible' &&
      !l.deleted_at &&
      activeSellerIds.has(l.seller_id)
  );

  if (params.categorySlug) {
    items = items.filter((l) => l.category_slug === params.categorySlug);
  }
  if (params.condition) {
    items = items.filter((l) => l.condition === params.condition);
  }
  if (params.minPrice !== undefined) {
    items = items.filter((l) => l.price_inr >= params.minPrice!);
  }
  if (params.maxPrice !== undefined) {
    items = items.filter((l) => l.price_inr <= params.maxPrice!);
  }
  if (q) {
    items = items.filter(
      (l) =>
        l.title.toLowerCase().includes(q) ||
        l.description.toLowerCase().includes(q) ||
        l.category_name.toLowerCase().includes(q) ||
        (l.meetup_spot || '').toLowerCase().includes(q)
    );
  }

  if (params.sort === 'price_asc') {
    items.sort((a, b) => a.price_inr - b.price_inr);
  } else if (params.sort === 'price_desc') {
    items.sort((a, b) => b.price_inr - a.price_inr);
  } else {
    items.sort(
      (a, b) => new Date(b.created_at).getTime() - new Date(a.created_at).getTime()
    );
  }

  const total = items.length;
  const page = Math.max(1, params.page || 1);
  const pageSize = params.pageSize || 24;
  const start = (page - 1) * pageSize;
  return { items: items.slice(start, start + pageSize), total };
}

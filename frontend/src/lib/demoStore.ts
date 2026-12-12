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

const STORAGE_KEY = 'unitrade_demo_state_v1';

// Clean vector SVG data URLs so demo listings have crisp, warm light-mode product visuals
function makeSvgThumb(title: string, subtitle: string, accent: string): string {
  const safeTitle = title.replace(/[<>&"']/g, '');
  const safeSub = subtitle.replace(/[<>&"']/g, '');
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="800" height="600" viewBox="0 0 800 600">
    <rect width="800" height="600" fill="#F3ECE9"/>
    <rect x="28" y="28" width="744" height="544" rx="20" fill="#FFFFFF" stroke="#E8DFDC" stroke-width="2"/>
    <circle cx="400" cy="240" r="56" fill="#F4E6E7" stroke="${accent}" stroke-width="2"/>
    <text x="400" y="248" text-anchor="middle" fill="#7A1C24" font-family="sans-serif" font-size="24" font-weight="800">HITK</text>
    <text x="400" y="348" text-anchor="middle" fill="#23191A" font-family="sans-serif" font-size="26" font-weight="700">${safeTitle.slice(0, 32)}</text>
    <text x="400" y="384" text-anchor="middle" fill="#6E5D5F" font-family="sans-serif" font-size="16" font-weight="500">${safeSub}</text>
  </svg>`;
  return `data:image/svg+xml;utf8,${encodeURIComponent(svg)}`;
}

function createInitialDemoState(): DemoState {
  const now = Date.now();
  const h = (hrs: number) => new Date(now - hrs * 3600_000).toISOString();

  const profiles: Profile[] = [
    {
      id: 'demo-student-1',
      full_name: 'Meera Joshi',
      department: 'Computer Science & Engineering',
      academic_year: '2nd Year',
      avatar_url: null,
      expected_graduation_year: 2029,
      reverify_required: false,
      is_admin: true, // Demo student also has moderator access for easy testing
      status: 'active',
      created_at: h(720),
    },
    {
      id: 'demo-seller-rohan',
      full_name: 'Rohan Kulkarni',
      department: 'Mechanical Engineering',
      academic_year: '3rd Year',
      avatar_url: null,
      expected_graduation_year: 2028,
      reverify_required: false,
      is_admin: false,
      status: 'active',
      created_at: h(900),
    },
    {
      id: 'demo-seller-ananya',
      full_name: 'Ananya Mehta',
      department: 'Chemical Engineering',
      academic_year: '4th Year',
      avatar_url: null,
      expected_graduation_year: 2027,
      reverify_required: false,
      is_admin: false,
      status: 'active',
      created_at: h(1000),
    },
    {
      id: 'demo-seller-siddharth',
      full_name: 'Siddharth Rao',
      department: 'Electronics & Communication Engineering',
      academic_year: '4th Year',
      avatar_url: null,
      expected_graduation_year: 2027,
      reverify_required: false,
      is_admin: false,
      status: 'active',
      created_at: h(850),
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
      seller_id: 'demo-seller-rohan',
      category_id: 'cat-2',
      category_name: 'Engineering Drawing Kits',
      category_slug: 'engineering-drawing-kits',
      title: 'Omega Mini Drafter + A2 Drawing Sheet Tube',
      description:
        'Complete 1st-year Engineering Drawing kit: Omega mini drafter with intact scale lock, waterproof A2 drawing sheet tube, and roller scale. Used for one semester only.',
      price_inr: 650,
      condition: 'like_new',
      status: 'available',
      moderation_status: 'visible',
      deleted_at: null,
      expires_at: new Date(now + 80 * 86400_000).toISOString(),
      created_at: h(2),
      updated_at: h(2),
      seller_name: 'Rohan Kulkarni',
      seller_department: 'Mechanical Engineering',
      seller_academic_year: '3rd Year',
      seller_avatar_url: null,
      cover_storage_path: makeSvgThumb('Omega Mini Drafter + Tube', 'ED KITS • LIKE NEW', '#6D5DF6'),
      cover_thumb_path: makeSvgThumb('Omega Mini Drafter + Tube', 'ED KITS • LIKE NEW', '#6D5DF6'),
      images: [
        {
          id: 'img-1',
          listing_id: 'list-1',
          storage_path: makeSvgThumb('Omega Mini Drafter + Tube', 'PHOTO 1 / 2', '#6D5DF6'),
          thumb_path: null,
          position: 0,
        },
        {
          id: 'img-1b',
          listing_id: 'list-1',
          storage_path: makeSvgThumb('A2 Sheet Tube & Roller Scale', 'PHOTO 2 / 2', '#22C55E'),
          thumb_path: null,
          position: 1,
        },
      ],
    },
    {
      id: 'list-2',
      seller_id: 'demo-seller-ananya',
      category_id: 'cat-3',
      category_name: 'Lab Essentials',
      category_slug: 'lab-essentials',
      title: 'White Cotton Chemistry Lab Coat (Size M)',
      description:
        'Full-sleeve 100% cotton coat with two front pockets. Zero acid spots, freshly washed. Fits 5\'5" to 5\'10".',
      price_inr: 250,
      condition: 'like_new',
      status: 'available',
      moderation_status: 'visible',
      deleted_at: null,
      expires_at: new Date(now + 85 * 86400_000).toISOString(),
      created_at: h(5),
      updated_at: h(5),
      seller_name: 'Ananya Mehta',
      seller_department: 'Chemical Engineering',
      seller_academic_year: '4th Year',
      seller_avatar_url: null,
      cover_storage_path: makeSvgThumb('Chemistry Lab Coat (M)', 'LAB ESSENTIALS • ₹250', '#22C55E'),
      cover_thumb_path: makeSvgThumb('Chemistry Lab Coat (M)', 'LAB ESSENTIALS • ₹250', '#22C55E'),
      images: [
        {
          id: 'img-2',
          listing_id: 'list-2',
          storage_path: makeSvgThumb('Chemistry Lab Coat (M)', 'LAB ESSENTIALS • ₹250', '#22C55E'),
          thumb_path: null,
          position: 0,
        },
      ],
    },
    {
      id: 'list-3',
      seller_id: 'demo-seller-siddharth',
      category_id: 'cat-1',
      category_name: 'Hostel Essentials',
      category_slug: 'hostel-essentials',
      title: 'Prestige 1.5L Electric Kettle + Study Lamp',
      description:
        'Auto-shutoff kettle plus flexible warm-LED study lamp. Graduating next month, pickup near Central Library.',
      price_inr: 550,
      condition: 'good',
      status: 'available',
      moderation_status: 'visible',
      deleted_at: null,
      expires_at: new Date(now + 75 * 86400_000).toISOString(),
      created_at: h(9),
      updated_at: h(9),
      seller_name: 'Siddharth Rao',
      seller_department: 'Electronics & Communication Engineering',
      seller_academic_year: '4th Year',
      seller_avatar_url: null,
      cover_storage_path: makeSvgThumb('Prestige Kettle + LED Lamp', 'HOSTEL ESSENTIALS • ₹550', '#F59E0B'),
      cover_thumb_path: makeSvgThumb('Prestige Kettle + LED Lamp', 'HOSTEL ESSENTIALS • ₹550', '#F59E0B'),
      images: [
        {
          id: 'img-3',
          listing_id: 'list-3',
          storage_path: makeSvgThumb('Prestige Kettle + LED Lamp', 'HOSTEL ESSENTIALS • ₹550', '#F59E0B'),
          thumb_path: null,
          position: 0,
        },
      ],
    },
    {
      id: 'list-4',
      seller_id: 'demo-seller-ananya',
      category_id: 'cat-7',
      category_name: 'Cycles',
      category_slug: 'cycles',
      title: 'Hero Sprint Next 26T Single-Speed Cycle',
      description:
        'Recently serviced brakes and chain, includes number lock and front basket. Smooth ride between hostels and academic block.',
      price_inr: 3400,
      condition: 'good',
      status: 'available',
      moderation_status: 'visible',
      deleted_at: null,
      expires_at: new Date(now + 60 * 86400_000).toISOString(),
      created_at: h(16),
      updated_at: h(16),
      seller_name: 'Ananya Mehta',
      seller_department: 'Chemical Engineering',
      seller_academic_year: '4th Year',
      seller_avatar_url: null,
      cover_storage_path: makeSvgThumb('Hero Sprint 26T Cycle', 'CYCLES • ₹3,400', '#6D5DF6'),
      cover_thumb_path: makeSvgThumb('Hero Sprint 26T Cycle', 'CYCLES • ₹3,400', '#6D5DF6'),
      images: [
        {
          id: 'img-4',
          listing_id: 'list-4',
          storage_path: makeSvgThumb('Hero Sprint 26T Cycle', 'CYCLES • ₹3,400', '#6D5DF6'),
          thumb_path: null,
          position: 0,
        },
      ],
    },
    {
      id: 'list-5',
      seller_id: 'demo-seller-siddharth',
      category_id: 'cat-5',
      category_name: 'Electronics',
      category_slug: 'electronics',
      title: 'Casio fx-991EX ClassWiz Scientific Calculator',
      description:
        'Allowed in all end-sem exams. Solar + battery working cleanly, slide hard-case included.',
      price_inr: 700,
      condition: 'like_new',
      status: 'available',
      moderation_status: 'visible',
      deleted_at: null,
      expires_at: new Date(now + 70 * 86400_000).toISOString(),
      created_at: h(24),
      updated_at: h(24),
      seller_name: 'Siddharth Rao',
      seller_department: 'Electronics & Communication Engineering',
      seller_academic_year: '4th Year',
      seller_avatar_url: null,
      cover_storage_path: makeSvgThumb('Casio fx-991EX ClassWiz', 'ELECTRONICS • ₹700', '#22C55E'),
      cover_thumb_path: makeSvgThumb('Casio fx-991EX ClassWiz', 'ELECTRONICS • ₹700', '#22C55E'),
      images: [
        {
          id: 'img-5',
          listing_id: 'list-5',
          storage_path: makeSvgThumb('Casio fx-991EX ClassWiz', 'ELECTRONICS • ₹700', '#22C55E'),
          thumb_path: null,
          position: 0,
        },
      ],
    },
    {
      id: 'list-6',
      seller_id: 'demo-seller-rohan',
      category_id: 'cat-6',
      category_name: 'Furniture',
      category_slug: 'furniture',
      title: 'Foldable Wooden Bed Study Table with Cup Slot',
      description:
        'Sturdy laptop table that folds flat under any hostel bunk bed. Zero scratches on top surface.',
      price_inr: 380,
      condition: 'good',
      status: 'available',
      moderation_status: 'visible',
      deleted_at: null,
      expires_at: new Date(now + 82 * 86400_000).toISOString(),
      created_at: h(36),
      updated_at: h(36),
      seller_name: 'Rohan Kulkarni',
      seller_department: 'Mechanical Engineering',
      seller_academic_year: '3rd Year',
      seller_avatar_url: null,
      cover_storage_path: makeSvgThumb('Foldable Bed Study Table', 'FURNITURE • ₹380', '#FFB785'),
      cover_thumb_path: makeSvgThumb('Foldable Bed Study Table', 'FURNITURE • ₹380', '#FFB785'),
      images: [
        {
          id: 'img-6',
          listing_id: 'list-6',
          storage_path: makeSvgThumb('Foldable Bed Study Table', 'FURNITURE • ₹380', '#FFB785'),
          thumb_path: null,
          position: 0,
        },
      ],
    },
    {
      id: 'list-7',
      seller_id: 'demo-student-1',
      category_id: 'cat-4',
      category_name: 'Books & Academic Materials',
      category_slug: 'books-academic-materials',
      title: 'CLRS Introduction to Algorithms (3rd Ed) + Notes',
      description:
        'Clean pages with zero pen markings. Bonus handwritten DSA exam cheat-sheets included.',
      price_inr: 450,
      condition: 'like_new',
      status: 'available',
      moderation_status: 'visible',
      deleted_at: null,
      expires_at: new Date(now + 88 * 86400_000).toISOString(),
      created_at: h(14),
      updated_at: h(14),
      seller_name: 'Meera Joshi',
      seller_department: 'Computer Science & Engineering',
      seller_academic_year: '2nd Year',
      seller_avatar_url: null,
      cover_storage_path: makeSvgThumb('CLRS Algorithms 3rd Ed', 'BOOKS • ₹450', '#6D5DF6'),
      cover_thumb_path: makeSvgThumb('CLRS Algorithms 3rd Ed', 'BOOKS • ₹450', '#6D5DF6'),
      images: [
        {
          id: 'img-7',
          listing_id: 'list-7',
          storage_path: makeSvgThumb('CLRS Algorithms 3rd Ed', 'BOOKS • ₹450', '#6D5DF6'),
          thumb_path: null,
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
      seller_id: 'demo-seller-rohan',
      last_message_at: h(0.2),
      last_message_preview: 'Yes, roller scale + compass box included. Can meet at Main Canteen after 1 PM.',
      buyer_last_read_at: h(1),
      seller_last_read_at: h(0.2),
      created_at: h(1.5),
    },
  ];

  const messages: Message[] = [
    {
      id: 'msg-1',
      conversation_id: 'convo-1',
      sender_id: 'demo-student-1',
      body: 'Hi! Is the Omega mini drafter and A2 tube still available?',
      created_at: h(1.4),
    },
    {
      id: 'msg-2',
      conversation_id: 'convo-1',
      sender_id: 'demo-seller-rohan',
      body: 'Yes! No cracks or loose screws. Used for one semester only.',
      created_at: h(1.1),
    },
    {
      id: 'msg-3',
      conversation_id: 'convo-1',
      sender_id: 'demo-seller-rohan',
      body: 'Yes, roller scale + compass box included. Can meet at Main Canteen after 1 PM.',
      created_at: h(0.2),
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
        reporter_id: 'demo-seller-siddharth',
        target_type: 'listing',
        target_id: 'list-4',
        reason: 'Misleading or fake',
        notes: 'Verify if lock key is included.',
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
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) {
      const init = createInitialDemoState();
      localStorage.setItem(STORAGE_KEY, JSON.stringify(init));
      return init;
    }
    return JSON.parse(raw) as DemoState;
  } catch {
    return createInitialDemoState();
  }
}

export function saveDemoState(state: DemoState): void {
  localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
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
    sort?: 'newest' | 'price_asc' | 'price_desc';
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
        l.category_name.toLowerCase().includes(q)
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

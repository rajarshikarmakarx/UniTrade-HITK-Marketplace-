import { Link } from 'react-router-dom';
import {
  ArrowRight,
  MapPin,
  MessageCircle,
  Plus,
  Search,
  ShieldCheck,
  Users,
} from 'lucide-react';
import { useAuth } from '../../app/AuthContext';

const STEPS = [
  {
    step: 'STEP 01',
    title: 'Find it or list it',
    body: 'Shop for what you need, or post an item with photos, its condition, and an asking price.',
    icon: Search,
  },
  {
    step: 'STEP 02',
    title: 'Chat with a student',
    body: 'Ask questions, agree on a price, and pick a public spot on campus to meet.',
    icon: MessageCircle,
  },
  {
    step: 'STEP 03',
    title: 'Meet and trade',
    body: "Check the item together, then pay in person. UniTrade doesn't handle payments.",
    icon: MapPin,
  },
];

const FEATURED_CATEGORIES = [
  {
    title: 'Engineering kits',
    subtitle: 'Drawing tools and lab gear',
    image: '/demo/drawing-kit-thumb.webp',
    to: '/category/engineering-drawing-kits',
  },
  {
    title: 'Calculators',
    subtitle: 'Scientific calculators and cases',
    image: '/demo/calculator.webp',
    to: '/category/electronics',
  },
  {
    title: 'Books',
    subtitle: 'Textbooks and course notes',
    image: '/demo/math-book.webp',
    to: '/category/books-academic-materials',
  },
];

const FAQS = [
  {
    q: 'Who can use UniTrade?',
    a: 'UniTrade is for students at your college. The same student can buy and sell.',
  },
  {
    q: 'Can I pay through UniTrade?',
    a: 'No. Use chat to agree on the price and meetup details, then pay the seller in person.',
  },
  {
    q: 'Where should we meet?',
    a: 'Pick a busy, public place on campus, like the library entrance, and check the item before paying.',
  },
];

export function LandingPage() {
  const { isAuthenticated } = useAuth();
  const sellLink = isAuthenticated ? '/sell' : '/login?redirect=/sell';

  return (
    <div className="max-w-[1200px] mx-auto px-4 sm:px-6 lg:px-8 py-6 sm:py-10 flex flex-col gap-10 sm:gap-12">
      {/* Split Hero */}
      <section className="grid grid-cols-1 lg:grid-cols-12 gap-7 lg:gap-10 items-center">
        <div className="lg:col-span-6 flex flex-col items-start gap-4">
          <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-sage text-sage-text text-[11px] font-bold tracking-[0.06em] uppercase">
            <Users className="w-3.5 h-3.5" aria-hidden="true" />
            <span>Your college marketplace</span>
          </span>

          <h1 className="text-[36px] sm:text-[46px] lg:text-[52px] font-bold text-navy leading-[1.06] tracking-[-0.025em]">
            Give good gear
            <br />
            another semester.
          </h1>

          <p className="text-[15px] sm:text-[16px] text-ink-secondary max-w-[440px] leading-relaxed">
            Buy and sell used essentials with students at your college. Chat on UniTrade, then meet on campus to trade.
          </p>

          <div className="flex flex-wrap items-center gap-3 pt-1">
            <Link
              to="/browse"
              className="h-11 inline-flex items-center justify-center gap-2 px-5 rounded-control bg-accent hover:bg-accent-hover text-navy text-[13px] font-semibold transition-colors"
            >
              <span>Browse listings</span>
              <ArrowRight className="w-4 h-4" aria-hidden="true" />
            </Link>
            <Link
              to={sellLink}
              className="h-11 inline-flex items-center justify-center gap-1.5 px-5 rounded-control bg-surface border border-border-subtle hover:bg-surface-soft text-navy text-[13px] font-semibold transition-colors"
            >
              <Plus className="w-4 h-4" aria-hidden="true" />
              <span>List an item</span>
            </Link>
          </div>
        </div>

        <div className="lg:col-span-6">
          <div className="relative rounded-[20px] overflow-hidden border border-border-subtle shadow-card aspect-[4/3] sm:aspect-[16/11] lg:aspect-[5/4] bg-surface-muted">
            <img
              src="/home-campus-meetup.webp"
              alt="College students handing off an item at a campus table"
              width={598}
              height={376}
              fetchPriority="high"
              decoding="async"
              className="w-full h-full object-cover"
            />
            <span className="absolute bottom-3.5 left-3.5 inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-full bg-surface/95 shadow-sm text-[12px] font-semibold text-navy">
              <MapPin className="w-3.5 h-3.5 text-sage-text" aria-hidden="true" />
              <span>Meet on campus</span>
            </span>
          </div>
        </div>
      </section>

      {/* 3-Column Trust Strip */}
      <section
        aria-label="Campus trust highlights"
        className="rounded-[14px] bg-sage border border-sage-border px-5 py-3.5 grid grid-cols-1 sm:grid-cols-3 gap-2.5 sm:gap-4 text-center"
      >
        <div className="inline-flex items-center justify-center gap-2 text-[13px] font-medium text-sage-text">
          <Users className="w-4 h-4 shrink-0" aria-hidden="true" />
          <span>Only students at your college</span>
        </div>
        <div className="inline-flex items-center justify-center gap-2 text-[13px] font-medium text-sage-text">
          <MessageCircle className="w-4 h-4 shrink-0" aria-hidden="true" />
          <span>Chat before you meet</span>
        </div>
        <div className="inline-flex items-center justify-center gap-2 text-[13px] font-medium text-sage-text">
          <ShieldCheck className="w-4 h-4 shrink-0" aria-hidden="true" />
          <span>Pay in person, never online</span>
        </div>
      </section>

      {/* How It Works */}
      <section id="how-it-works" className="scroll-mt-24 flex flex-col gap-5">
        <div>
          <span className="text-[11px] font-bold tracking-[0.06em] uppercase text-ink-secondary">
            How it works
          </span>
          <h2 className="text-[26px] sm:text-[28px] font-bold text-navy tracking-tight mt-1">
            From listing to handoff
          </h2>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-3 gap-4 sm:gap-5">
          {STEPS.map((item) => {
            const Icon = item.icon;
            return (
              <div
                key={item.step}
                className="rounded-card bg-surface border border-border-subtle shadow-card p-5 sm:p-6 flex flex-col gap-3"
              >
                <div className="flex items-center justify-between">
                  <span className="w-9 h-9 rounded-control bg-sage text-sage-text flex items-center justify-center">
                    <Icon className="w-4 h-4" aria-hidden="true" />
                  </span>
                  <span className="text-[11px] font-bold tracking-wider text-ink-muted">
                    {item.step}
                  </span>
                </div>
                <h3 className="text-[16px] font-bold text-navy">{item.title}</h3>
                <p className="text-[13px] text-ink-secondary leading-relaxed">{item.body}</p>
              </div>
            );
          })}
        </div>
      </section>

      {/* Campus Gear Showcase */}
      <section className="flex flex-col gap-5">
        <div className="flex flex-wrap items-end justify-between gap-3">
          <div>
            <span className="text-[11px] font-bold tracking-[0.06em] uppercase text-ink-secondary">
              Campus gear
            </span>
            <h2 className="text-[26px] sm:text-[28px] font-bold text-navy tracking-tight mt-1">
              Find what your classes need
            </h2>
          </div>

          <Link
            to="/browse"
            className="h-9 inline-flex items-center gap-1.5 px-3.5 rounded-control bg-surface border border-border-subtle text-[13px] font-semibold text-navy hover:bg-surface-soft transition-colors"
          >
            <span>View all listings</span>
            <ArrowRight className="w-3.5 h-3.5" aria-hidden="true" />
          </Link>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-3 gap-4 sm:gap-5">
          {FEATURED_CATEGORIES.map((cat) => (
            <Link
              key={cat.title}
              to={cat.to}
              className="group rounded-card bg-surface border border-border-subtle shadow-card hover:shadow-card-hover transition-all overflow-hidden flex flex-col"
            >
              <div className="aspect-[16/9] w-full bg-surface-muted overflow-hidden">
                <img
                  src={cat.image}
                  alt={cat.title}
                  width={432}
                  height={239}
                  loading="lazy"
                  decoding="async"
                  className="w-full h-full object-cover group-hover:scale-[1.03] transition-transform duration-200"
                />
              </div>
              <div className="p-4 flex items-center justify-between gap-3">
                <div>
                  <h3 className="text-[15px] font-bold text-navy">{cat.title}</h3>
                  <p className="text-[12px] text-ink-secondary mt-0.5">{cat.subtitle}</p>
                </div>
                <ArrowRight
                  className="w-4 h-4 text-ink-secondary group-hover:text-navy group-hover:translate-x-0.5 transition-all shrink-0"
                  aria-hidden="true"
                />
              </div>
            </Link>
          ))}
        </div>
      </section>

      {/* For Sellers Dark Navy Banner */}
      <section className="rounded-[20px] bg-navy overflow-hidden grid grid-cols-1 lg:grid-cols-12 items-stretch shadow-card">
        <div className="lg:col-span-7 p-7 sm:p-10 flex flex-col justify-center gap-3">
          <span className="text-[11px] font-bold tracking-[0.06em] uppercase text-[#B8BAC8]">
            For sellers
          </span>
          <h2 className="text-[28px] sm:text-[34px] font-bold text-white leading-tight tracking-tight">
            Done with it? Pass it on.
          </h2>
          <p className="text-[14px] text-[#C8CAD8] max-w-[460px] leading-relaxed">
            That calculator in your drawer might be exactly what someone needs for class. List it, reply to messages, and hand it off on campus.
          </p>
          <div className="pt-2">
            <Link
              to={sellLink}
              className="h-10 inline-flex items-center gap-1.5 px-4 rounded-control bg-accent hover:bg-accent-hover text-navy text-[13px] font-semibold transition-colors"
            >
              <Plus className="w-4 h-4" aria-hidden="true" />
              <span>List an item</span>
            </Link>
          </div>
        </div>

        <div className="lg:col-span-5 relative bg-[#1F2030] min-h-[190px] lg:min-h-[240px] flex items-center justify-end overflow-hidden">
          <img
            src="/home-seller-banner.webp"
            alt="Scientific calculator, grid notebook, and set square"
            width={460}
            height={218}
            loading="lazy"
            decoding="async"
            className="w-full h-full object-cover object-center"
          />
          <div
            aria-hidden="true"
            className="hidden lg:block pointer-events-none absolute inset-y-0 left-0 w-16 bg-gradient-to-r from-navy to-transparent"
          />
        </div>
      </section>

      {/* Good To Know FAQ */}
      <section className="grid grid-cols-1 lg:grid-cols-12 gap-6 lg:gap-10 items-start pb-2">
        <div className="lg:col-span-4">
          <span className="text-[11px] font-bold tracking-[0.06em] uppercase text-ink-secondary">
            Good to know
          </span>
          <h2 className="text-[26px] sm:text-[28px] font-bold text-navy tracking-tight mt-1">
            Before you trade
          </h2>
        </div>

        <div className="lg:col-span-8 divide-y divide-border-subtle">
          {FAQS.map((item) => (
            <div key={item.q} className="py-4 first:pt-0 last:pb-0">
              <h3 className="text-[14px] font-bold text-navy">{item.q}</h3>
              <p className="text-[13px] text-ink-secondary mt-1 leading-relaxed">{item.a}</p>
            </div>
          ))}
        </div>
      </section>
    </div>
  );
}

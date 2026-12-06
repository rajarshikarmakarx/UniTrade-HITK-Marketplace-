import { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import {
  ArrowRight,
  Lock,
  MapPin,
  MessageSquare,
  School,
  ShieldCheck,
  Store,
  Verified,
  Wallet,
} from 'lucide-react';
import { useAuth } from '../../app/AuthContext';
import { getCategories, searchListings } from '../../lib/marketplaceApi';
import {
  conditionLabel,
  conditionToneClass,
  formatInr,
  formatRelativeTime,
} from '../../lib/format';
import type { Listing } from '../../types/domain';

type HeroTab = 'all' | 'hostel' | 'gear' | 'books' | 'chat';

export function LandingPage() {
  const { isAuthenticated } = useAuth();
  const navigate = useNavigate();
  const [activeTab, setActiveTab] = useState<HeroTab>('all');

  const { data: categories = [] } = useQuery({
    queryKey: ['categories'],
    queryFn: getCategories,
  });

  const { data: listingsData, isLoading } = useQuery({
    queryKey: ['landing-preview-listings'],
    queryFn: () => searchListings({ sort: 'newest', page: 1, pageSize: 24 }),
  });

  const allItems = listingsData?.items || [];
  const totalCount = listingsData?.total || allItems.length;

  const hostelItems = allItems
    .filter((i) => i.category_slug === 'hostel-essentials' || i.category_slug === 'furniture')
    .slice(0, 3);
  const gearItems = allItems
    .filter((i) => i.category_slug === 'engineering-drawing-kits' || i.category_slug === 'lab-essentials')
    .slice(0, 3);
  const booksTechItems = allItems
    .filter((i) => i.category_slug === 'books-academic-materials' || i.category_slug === 'electronics')
    .slice(0, 3);

  const handleBuyOrChat = (listingId: string) => {
    if (!isAuthenticated) {
      navigate(`/login?redirect=${encodeURIComponent(`/listings/${listingId}`)}`);
      return;
    }
    navigate(`/listings/${listingId}`);
  };

  return (
    <div className="flex flex-col">
      {/* HERO SECTION */}
      <section className="pt-14 pb-12 px-gutter-md sm:px-gutter-lg">
        <div className="max-w-6xl mx-auto flex flex-col items-center text-center gap-gutter-lg">
          <h1 className="font-display text-3xl sm:text-5xl md:text-[56px] md:leading-[62px] tracking-[-1.2px] font-bold text-dark-on-surface max-w-3xl text-balance">
            The campus marketplace built for students, by students.
          </h1>
          <p className="text-base sm:text-[17px] leading-relaxed text-dark-on-surface-variant max-w-2xl">
            Browse used hostel essentials, ED kits, lab coats, books, and cycles for sale across Heritage Institute of Technology. Sign in with your{' '}
            <span className="font-mono text-dark-primary">@heritageit.edu.in</span> email when you're ready to buy or sell.
          </p>

          <div className="flex flex-wrap items-center justify-center gap-gutter-md pt-1">
            <Link
              to="/browse"
              className="inline-flex items-center justify-center gap-2 px-6 min-h-[44px] rounded bg-dark-inverse-surface text-dark-inverse-on-surface text-sm font-medium hover:opacity-90 transition-opacity duration-state-change"
            >
              <span>Browse Marketplace</span>
              <ArrowRight className="w-4 h-4" aria-hidden="true" />
            </Link>
            <Link
              to={isAuthenticated ? '/sell' : '/login?redirect=/sell'}
              className="inline-flex items-center justify-center gap-2 px-6 min-h-[44px] rounded bg-dark-surface-container-high text-dark-on-surface border border-dark-outline-variant text-sm font-medium hover:bg-dark-surface-container-highest transition-colors duration-state-change"
            >
              <span>Sell Your Stuff</span>
            </Link>
          </div>

          {/* Interactive Tabbed Live Marketplace Board */}
          <div id="hero-tabs-board" className="w-full mt-4 flex flex-col items-center gap-gutter-lg text-left">
            <div
              role="tablist"
              aria-label="Campus marketplace views"
              className="inline-flex flex-wrap items-center justify-center gap-1 p-1 rounded-full bg-dark-surface-container-low border border-dark-outline-variant"
            >
              {(
                [
                  { id: 'all', label: 'All Listings' },
                  { id: 'hostel', label: 'Hostel & Furniture' },
                  { id: 'gear', label: 'ED Kits & Lab Gear' },
                  { id: 'books', label: 'Books & Electronics' },
                  { id: 'chat', label: 'Campus Chatroom' },
                ] as const
              ).map((tab) => (
                <button
                  key={tab.id}
                  type="button"
                  role="tab"
                  aria-selected={activeTab === tab.id}
                  onClick={() => setActiveTab(tab.id)}
                  className={`px-4 py-1.5 rounded-full text-sm font-medium transition-colors duration-state-change ${
                    activeTab === tab.id
                      ? 'bg-dark-inverse-surface text-dark-inverse-on-surface'
                      : 'text-dark-on-surface-variant hover:text-dark-on-surface'
                  }`}
                >
                  {tab.label}
                </button>
              ))}
            </div>

            {/* Panel: All Listings Table */}
            {activeTab === 'all' && (
              <div className="w-full rounded-lg bg-dark-surface-container-lowest border border-dark-outline-variant overflow-hidden">
                <div className="px-gutter-lg py-gutter-md border-b border-dark-outline-variant flex flex-wrap items-center justify-between gap-gutter-md">
                  <div className="flex items-center gap-2">
                    <Store className="w-4 h-4 text-dark-primary" aria-hidden="true" />
                    <span className="font-title text-sm font-semibold text-dark-on-surface">
                      Live campus listings — open to browse
                    </span>
                  </div>
                  <div className="flex items-center gap-4">
                    <span className="font-mono text-xs text-dark-on-surface-variant tabular-nums">
                      {totalCount} ACTIVE • @HERITAGEIT.EDU.IN
                    </span>
                    <Link
                      to="/browse"
                      className="font-mono text-xs text-dark-primary hover:underline"
                    >
                      View all →
                    </Link>
                  </div>
                </div>

                {isLoading ? (
                  <div className="p-8 text-center font-mono text-xs text-dark-on-surface-variant">
                    Loading live campus inventory...
                  </div>
                ) : (
                  <div className="w-full overflow-x-auto">
                    <table className="w-full text-left border-collapse">
                      <thead>
                        <tr className="border-b border-dark-outline-variant text-dark-on-surface-variant font-mono text-xs">
                          <th scope="col" className="py-2.5 px-gutter-lg">ITEM & SELLER</th>
                          <th scope="col" className="py-2.5 px-gutter-md">CATEGORY</th>
                          <th scope="col" className="py-2.5 px-gutter-md">CONDITION</th>
                          <th scope="col" className="py-2.5 px-gutter-md">POSTED</th>
                          <th scope="col" className="py-2.5 px-gutter-md text-right">PRICE</th>
                          <th scope="col" className="py-2.5 px-gutter-lg text-right">ACTION</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-dark-outline-variant">
                        {allItems.slice(0, 6).map((item) => (
                          <tr
                            key={item.id}
                            className="hover:bg-dark-surface-container-low transition-colors duration-state-change"
                          >
                            <td className="py-3 px-gutter-lg">
                              <Link to={`/listings/${item.id}`} className="flex flex-col">
                                <span className="font-title text-sm font-semibold text-dark-on-surface hover:text-dark-primary">
                                  {item.title}
                                </span>
                                <span className="text-xs text-dark-on-surface-variant">
                                  {item.seller_name} • {item.seller_academic_year}
                                </span>
                              </Link>
                            </td>
                            <td className="py-3 px-gutter-md">
                              <Link
                                to={`/category/${item.category_slug}`}
                                className="inline-flex items-center px-2 py-0.5 rounded bg-dark-surface-container-high text-dark-primary font-mono text-xs"
                              >
                                {item.category_name}
                              </Link>
                            </td>
                            <td className={`py-3 px-gutter-md font-mono text-xs ${conditionToneClass(item.condition)}`}>
                              {conditionLabel(item.condition)}
                            </td>
                            <td className="py-3 px-gutter-md font-mono text-xs text-dark-on-surface-variant">
                              {formatRelativeTime(item.created_at)}
                            </td>
                            <td className="py-3 px-gutter-md text-right font-mono text-sm font-semibold text-dark-on-surface tabular-nums">
                              {formatInr(item.price_inr)}
                            </td>
                            <td className="py-3 px-gutter-lg text-right">
                              <button
                                type="button"
                                onClick={() => handleBuyOrChat(item.id)}
                                className="inline-flex items-center gap-1 px-3 py-1.5 rounded bg-dark-surface-container-high border border-dark-outline-variant text-dark-on-surface hover:border-accent font-mono text-xs"
                              >
                                {isAuthenticated ? 'View / Chat' : 'View Item'}
                              </button>
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                )}
              </div>
            )}

            {/* Panels 2–4: Filtered Live Preview Cards */}
            {(activeTab === 'hostel' || activeTab === 'gear' || activeTab === 'books') && (
              <PreviewCardsPanel
                title={
                  activeTab === 'hostel'
                    ? 'Hostel Essentials & Furniture'
                    : activeTab === 'gear'
                    ? 'ED Kits & Lab Essentials'
                    : 'Books & Electronics'
                }
                items={
                  activeTab === 'hostel'
                    ? hostelItems
                    : activeTab === 'gear'
                    ? gearItems
                    : booksTechItems
                }
                onSelect={handleBuyOrChat}
              />
            )}

            {/* Panel 5: Campus Chatroom Preview */}
            {activeTab === 'chat' && (
              <div className="w-full rounded-lg bg-dark-surface-container-lowest border border-dark-outline-variant overflow-hidden">
                <div className="grid grid-cols-1 md:grid-cols-3">
                  <div className="border-b md:border-b-0 md:border-r border-dark-outline-variant p-gutter-md flex flex-col gap-2 bg-dark-surface-container-low">
                    <span className="font-mono text-xs text-dark-on-surface-variant px-1">
                      PRIVATE CHATROOMS
                    </span>
                    <div className="p-3 rounded bg-dark-surface-container border border-accent flex flex-col gap-1">
                      <div className="flex items-center justify-between">
                        <span className="text-sm font-semibold text-dark-on-surface">Rohan Kulkarni</span>
                        <span className="font-mono text-xs text-success">Verified</span>
                      </div>
                      <span className="text-xs text-dark-on-surface-variant">
                        Omega Mini Drafter • ₹650
                      </span>
                    </div>
                    <div className="p-3 rounded bg-dark-surface-container-lowest border border-dark-outline-variant flex flex-col gap-1">
                      <div className="flex items-center justify-between">
                        <span className="text-sm font-semibold text-dark-on-surface">Ananya Mehta</span>
                        <span className="font-mono text-xs text-dark-on-surface-variant">12m</span>
                      </div>
                      <span className="text-xs text-dark-on-surface-variant">
                        Chemistry Lab Coat (M) • ₹250
                      </span>
                    </div>
                  </div>
                  <div className="md:col-span-2 p-gutter-md flex flex-col justify-between gap-4">
                    <div className="flex flex-col gap-2.5">
                      <div className="self-start max-w-md p-3 rounded-md bg-dark-surface-container border border-dark-outline-variant">
                        <p className="text-sm text-dark-on-surface">
                          Hey! Yes, the drafter and sheet tube are still available. Zero cracks.
                        </p>
                        <span className="font-mono text-[11px] text-dark-on-surface-variant mt-1 block">
                          10:14 AM • 3rd Yr Mechanical
                        </span>
                      </div>
                      <div className="self-end max-w-md p-3 rounded-md bg-dark-primary-container text-dark-on-primary-container">
                        <p className="text-sm">
                          Awesome! Can we meet near the Main Canteen after the 11 AM lecture?
                        </p>
                        <span className="font-mono text-[11px] opacity-80 mt-1 block">
                          10:15 AM • You
                        </span>
                      </div>
                    </div>
                    <div className="pt-3 border-t border-dark-outline-variant flex flex-wrap items-center justify-between gap-2">
                      <span className="font-mono text-xs text-dark-on-surface-variant">
                        Log in with @heritageit.edu.in to message sellers privately
                      </span>
                      <Link
                        to={isAuthenticated ? '/inbox' : '/login?redirect=/inbox'}
                        className="px-4 py-2 rounded bg-dark-primary-container text-dark-on-primary-container text-xs font-medium"
                      >
                        {isAuthenticated ? 'Open Inbox' : 'Log in to Chat'}
                      </Link>
                    </div>
                  </div>
                </div>
              </div>
            )}
          </div>
        </div>
      </section>

      {/*/!* CAMPUS SPOTS STRIP *!/*/}
      {/*<section className="py-8 border-y border-dark-outline-variant bg-dark-surface-container-lowest">*/}
      {/*  <div className="max-w-6xl mx-auto px-gutter-lg flex flex-wrap items-center justify-center md:justify-between gap-6 text-dark-on-surface-variant font-headline text-sm font-semibold">*/}
      {/*    <span>Heritage Central Library</span>*/}
      {/*    <span>Main Canteen</span>*/}
      {/*    <span>CB Block</span>*/}
      {/*    <span>ICT Block</span>*/}
      {/*    <span>Mech Workshop</span>*/}
      {/*    <span>CME Block</span>*/}
      {/*    <span>Campus Hostels</span>*/}
      {/*  </div>*/}
      {/*</section>*/}

      {/* FEATURE SECTION 1: BROWSE & DISCOVER */}
      <section id="categories-section" className="py-16 px-gutter-md sm:px-gutter-lg">
        <div className="max-w-6xl mx-auto flex flex-col gap-gutter-xl">
          <div className="flex flex-col gap-2 max-w-2xl">
            <span className="font-mono text-xs text-dark-primary uppercase">BROWSE & FILTER</span>
            <h2 className="font-headline text-3xl sm:text-[38px] sm:leading-[44px] font-semibold text-dark-on-surface">
              Find what you need, right on campus.
            </h2>
            <p className="text-base text-dark-on-surface-variant">
              Everyone can browse listings freely. Filter by category, condition, or price — no shipping fees and no scrolling past hundreds of group-chat messages.
            </p>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-gutter-lg items-stretch">
            {/* Bento 1: Categories */}
            <article className="h-full flex flex-col justify-between gap-gutter-lg p-gutter-lg rounded-lg bg-dark-surface-container-low border border-dark-outline-variant">
              <div className="p-gutter-md rounded-md bg-dark-surface-container-lowest border border-dark-outline-variant flex flex-wrap gap-2">
                {categories.map((cat) => (
                  <Link
                    key={cat.id}
                    to={`/category/${cat.slug}`}
                    className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded bg-dark-surface-container-high hover:border-accent border border-transparent text-dark-on-surface font-mono text-xs transition-colors duration-state-change"
                  >
                    {cat.name}
                  </Link>
                ))}
              </div>
              <header className="flex flex-col gap-1">
                <h3 className="font-title text-lg font-semibold text-dark-on-surface">
                  Eight campus-native categories
                </h3>
                <p className="text-sm text-dark-on-surface-variant">
                  Dedicated shelves for hostel essentials, ED kits, lab coats, books, electronics, furniture, cycles, and more.
                </p>
              </header>
            </article>

            {/* Bento 2: Campus Pickup */}
            <article className="h-full flex flex-col justify-between gap-gutter-lg p-gutter-lg rounded-lg bg-dark-surface-container-low border border-dark-outline-variant">
              <div className="p-gutter-md rounded-md bg-dark-surface-container-lowest border border-dark-outline-variant flex flex-col gap-2">
                <div className="flex items-center justify-between py-1.5 border-b border-dark-outline-variant text-sm">
                  <span>Central Library Steps</span>
                  <span className="font-mono text-xs text-success">BETWEEN LECTURES</span>
                </div>
                <div className="flex items-center justify-between py-1.5 border-b border-dark-outline-variant text-sm">
                  <span>Main Canteen</span>
                  <span className="font-mono text-xs text-dark-primary">LUNCH BREAK</span>
                </div>
                <div className="flex items-center justify-between py-1.5 text-sm">
                  <span>Mechanical Workshop Block</span>
                  <span className="font-mono text-xs text-dark-on-surface-variant">LAB HOURS</span>
                </div>
              </div>
              <header className="flex flex-col gap-1">
                <h3 className="font-title text-lg font-semibold text-dark-on-surface">
                  Zero-delivery campus meetups
                </h3>
                <p className="text-sm text-dark-on-surface-variant">
                  Inspect items in person at public campus landmarks and pay directly via cash or UPI at handoff.
                </p>
              </header>
            </article>

            {/* Bento 3: Price Transparency */}
            <article className="h-full flex flex-col justify-between gap-gutter-lg p-gutter-lg rounded-lg bg-dark-surface-container-low border border-dark-outline-variant">
              <div className="p-gutter-md rounded-md bg-dark-surface-container-lowest border border-dark-outline-variant flex items-center justify-between gap-4">
                <div className="flex flex-col gap-0.5">
                  <span className="font-mono text-xs text-dark-on-surface-variant">BOOKSTORE MRP</span>
                  <span className="font-headline text-2xl text-dark-on-surface-variant line-through tabular-nums">
                    ₹1,800
                  </span>
                </div>
                <ArrowRight className="w-5 h-5 text-dark-primary" aria-hidden="true" />
                <div className="flex flex-col gap-0.5">
                  <span className="font-mono text-xs text-success">SENIOR PRICE (SAVE 64%)</span>
                  <span className="font-headline text-2xl font-bold text-dark-on-surface tabular-nums">
                    ₹650
                  </span>
                </div>
              </div>
              <header className="flex flex-col gap-1">
                <h3 className="font-title text-lg font-semibold text-dark-on-surface">
                  Half the price of the campus store
                </h3>
                <p className="text-sm text-dark-on-surface-variant">
                  First-year gear like ED kits and lab coats are barely used for one semester. Buy them from seniors at student-friendly prices.
                </p>
              </header>
            </article>

            {/* Bento 4: @heritageit.edu.in Verification */}
            <article className="h-full flex flex-col justify-between gap-gutter-lg p-gutter-lg rounded-lg bg-dark-surface-container-low border border-dark-outline-variant">
              <div className="p-gutter-md rounded-md bg-dark-surface-container-lowest border border-dark-outline-variant flex items-center justify-between gap-3">
                <div className="flex items-center gap-3">
                  <School className="w-5 h-5 text-success shrink-0" aria-hidden="true" />
                  <div>
                    <p className="font-mono text-xs text-dark-on-surface">
                      @heritageit.edu.in OTP Auth
                    </p>
                    <p className="text-xs text-dark-on-surface-variant">
                      2nd Year • Mechanical Engineering
                    </p>
                  </div>
                </div>
                <span className="px-2.5 py-0.5 rounded-full bg-dark-surface-container-high text-success font-mono text-xs">
                  VERIFIED
                </span>
              </div>
              <header className="flex flex-col gap-1">
                <h3 className="font-title text-lg font-semibold text-dark-on-surface">
                  Heritage-only buying & selling
                </h3>
                <p className="text-sm text-dark-on-surface-variant">
                  Anyone can browse listings, while only verified <span className="font-mono text-dark-on-surface">@heritageit.edu.in</span> students can message sellers or post items—with emails never exposed publicly.
                </p>
              </header>
            </article>
          </div>
        </div>
      </section>

      {/* FEATURE SECTION 2: SELLER FLOW */}
      <section className="py-16 px-gutter-md sm:px-gutter-lg border-t border-dark-outline-variant">
        <div className="max-w-6xl mx-auto flex flex-col gap-gutter-xl">
          <div className="flex flex-col gap-2 max-w-2xl">
            <span className="font-mono text-xs text-dark-primary uppercase">SELL IN UNDER 2 MINUTES</span>
            <h2 className="font-headline text-3xl sm:text-[38px] sm:leading-[44px] font-semibold text-dark-on-surface">
              List your old gear before semester ends.
            </h2>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-gutter-lg">
            <article className="p-gutter-lg rounded-lg bg-dark-surface-container-low border border-dark-outline-variant flex flex-col justify-between gap-6">
              <div className="p-gutter-md rounded-md bg-dark-surface-container-lowest border border-dark-outline-variant flex flex-col gap-3">
                <div className="flex items-center justify-between font-mono text-xs">
                  <span className="text-dark-on-surface-variant">NEW LISTING</span>
                  <span className="text-dark-primary">ZERO FEE</span>
                </div>
                <div className="grid grid-cols-2 gap-2">
                  <div className="p-2.5 rounded bg-dark-surface-container border border-dark-outline-variant">
                    <span className="font-mono text-[11px] text-dark-on-surface-variant block">CATEGORY</span>
                    <span className="text-sm text-dark-on-surface">Lab Essentials</span>
                  </div>
                  <div className="p-2.5 rounded bg-dark-surface-container border border-dark-outline-variant">
                    <span className="font-mono text-[11px] text-dark-on-surface-variant block">ASKING PRICE</span>
                    <span className="text-sm text-dark-on-surface tabular-nums">₹250</span>
                  </div>
                </div>
              </div>
              <header className="flex flex-col gap-1">
                <h3 className="font-title text-lg font-semibold text-dark-on-surface">
                  Fast photo-first composer
                </h3>
                <p className="text-sm text-dark-on-surface-variant">
                  Upload up to 6 photos (compressed automatically in-browser), set a fixed price, and mark Sold with one tap.
                </p>
              </header>
            </article>

            <article className="p-gutter-lg rounded-lg bg-dark-surface-container-low border border-dark-outline-variant flex flex-col justify-between gap-6">
              <div className="p-gutter-md rounded-md bg-dark-surface-container-lowest border border-dark-outline-variant flex items-center justify-between gap-3">
                <div>
                  <p className="text-sm font-semibold text-dark-on-surface">1st Year Starter Pack</p>
                  <p className="text-xs text-dark-on-surface-variant">
                    Mini Drafter + Workshop Apron + Lab Coat
                  </p>
                </div>
                <span className="px-2.5 py-1 rounded bg-dark-primary-container text-dark-on-primary-container font-mono text-xs tabular-nums shrink-0">
                  ₹800 BUNDLE
                </span>
              </div>
              <header className="flex flex-col gap-1">
                <h3 className="font-title text-lg font-semibold text-dark-on-surface">
                  Private item-linked chatrooms
                </h3>
                <p className="text-sm text-dark-on-surface-variant">
                  Coordinate meetups without posting your phone number in giant WhatsApp groups.
                </p>
              </header>
            </article>
          </div>
        </div>
      </section>

      {/* STUDENT STORIES */}
      <section className="py-16 px-gutter-md sm:px-gutter-lg border-t border-dark-outline-variant">
        <div className="max-w-6xl mx-auto flex flex-col gap-gutter-xl">
          <div className="flex flex-col gap-2 max-w-2xl">
            <h2 className="font-headline text-3xl sm:text-[38px] sm:leading-[44px] font-semibold text-dark-on-surface">
              Built for the semester rush across every department.
            </h2>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-gutter-lg items-stretch">
            <article className="h-full p-gutter-lg rounded-lg bg-dark-primary-container text-dark-on-primary-container flex flex-col justify-between gap-gutter-lg">
              <p className="font-headline text-xl font-semibold">
                “Got my entire ED kit and workshop apron for ₹800 in my first week—saved over ₹1,400 from the bookstore.”
              </p>
              <div>
                <p className="text-sm font-semibold">Aditya Deshmukh</p>
                <p className="font-mono text-xs opacity-90">1ST YR MECHANICAL</p>
              </div>
            </article>

            <article className="h-full p-gutter-lg rounded-lg bg-dark-surface-container-low border border-dark-outline-variant flex flex-col justify-between gap-gutter-lg">
              <p className="text-base text-dark-on-surface">
                “Before graduating, I listed my electric kettle, study lamp, and two lab coats. Three juniors messaged within an hour.”
              </p>
              <div>
                <p className="text-sm font-semibold">Neha Krishnan</p>
                <p className="font-mono text-xs text-dark-on-surface-variant">FINAL YR CHEMICAL</p>
              </div>
            </article>

            <article className="h-full p-gutter-lg rounded-lg bg-dark-surface-container-low border border-dark-outline-variant flex flex-col justify-between gap-gutter-lg">
              <p className="text-base text-dark-on-surface">
                “Way cleaner than digging through 400 WhatsApp group messages. Filter by category, check condition, and chat.”
              </p>
              <div>
                <p className="text-sm font-semibold">Kabir Malhotra</p>
                <p className="font-mono text-xs text-dark-on-surface-variant">3RD YR ECE</p>
              </div>
            </article>
          </div>
        </div>
      </section>

      {/* TRUST & SAFETY */}
      <section className="py-16 px-gutter-md sm:px-gutter-lg border-t border-dark-outline-variant">
        <div className="max-w-6xl mx-auto flex flex-col gap-gutter-xl">
          <div className="flex flex-col gap-2 max-w-2xl">
            <h2 className="font-headline text-3xl sm:text-[38px] sm:leading-[44px] font-semibold text-dark-on-surface">
              Verified where it counts.
            </h2>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-gutter-lg">
            <div className="p-gutter-lg rounded-lg bg-dark-surface-container-low border border-dark-outline-variant flex flex-col gap-3">
              <Verified className="w-6 h-6 text-dark-primary" aria-hidden="true" />
              <h3 className="font-title text-sm font-semibold">Heritage ID Verified</h3>
              <p className="text-xs text-dark-on-surface-variant">
                Only students with an active @heritageit.edu.in email can list or message sellers.
              </p>
            </div>
            <div className="p-gutter-lg rounded-lg bg-dark-surface-container-low border border-dark-outline-variant flex flex-col gap-3">
              <Wallet className="w-6 h-6 text-success" aria-hidden="true" />
              <h3 className="font-title text-sm font-semibold">Zero Commission</h3>
              <p className="text-xs text-dark-on-surface-variant">
                Keep 100% of your sale price. Settle directly via cash or UPI at meetup.
              </p>
            </div>
            <div className="p-gutter-lg rounded-lg bg-dark-surface-container-low border border-dark-outline-variant flex flex-col gap-3">
              <Lock className="w-6 h-6 text-dark-primary" aria-hidden="true" />
              <h3 className="font-title text-sm font-semibold">Private Chatroom</h3>
              <p className="text-xs text-dark-on-surface-variant">
                Coordinate inside UniTrade without exposing your email or phone number.
              </p>
            </div>
            <div className="p-gutter-lg rounded-lg bg-dark-surface-container-low border border-dark-outline-variant flex flex-col gap-3">
              <MapPin className="w-6 h-6 text-dark-tertiary" aria-hidden="true" />
              <h3 className="font-title text-sm font-semibold">On-Campus Pickup</h3>
              <p className="text-xs text-dark-on-surface-variant">
                Meet safely at public spots like the Main Canteen or Central Library Steps.
              </p>
            </div>
          </div>
        </div>
      </section>

      {/* BOTTOM CTA & DOTTED WORDMARK */}
      <section className="py-16 px-gutter-md sm:px-gutter-lg border-t border-dark-outline-variant">
        <div className="max-w-6xl mx-auto flex flex-col items-center text-center gap-gutter-lg">
          <h2 className="font-headline text-3xl sm:text-4xl font-semibold text-dark-on-surface max-w-2xl">
            Semester starting or ending? Trade smarter on campus.
          </h2>
          <div className="flex flex-wrap items-center justify-center gap-3">
            <Link
              to={isAuthenticated ? '/sell' : '/login'}
              className="px-6 min-h-[44px] inline-flex items-center rounded bg-dark-inverse-surface text-dark-inverse-on-surface text-sm font-medium hover:opacity-90"
            >
              {isAuthenticated ? 'List an Item' : 'Log in with @heritageit.edu.in'}
            </Link>
            <Link
              to="/browse"
              className="px-6 min-h-[44px] inline-flex items-center rounded bg-dark-surface-container-high border border-dark-outline-variant text-sm font-medium text-dark-on-surface hover:bg-dark-surface-container-highest"
            >
              Browse All Listings
            </Link>
          </div>

          <div className="w-full mt-8 py-12 rounded-lg dotted-wordmark border border-dark-outline-variant flex items-center justify-center">
            <span className="font-display text-4xl sm:text-5xl font-bold text-dark-on-surface tracking-tight">
              [U] UniTrade
            </span>
          </div>
        </div>
      </section>

      {/* FOOTER */}
      <footer className="border-t border-dark-outline-variant py-12 px-gutter-md sm:px-gutter-lg bg-dark-surface-container-lowest">
        <div className="max-w-6xl mx-auto grid grid-cols-2 md:grid-cols-4 gap-8">
          <div className="col-span-2 md:col-span-1 flex flex-col gap-2">
            <span className="font-headline text-lg font-semibold">[U] UniTrade</span>
            <p className="text-xs text-dark-on-surface-variant">
              Heritage Institute of Technology peer-to-peer student marketplace.
            </p>
            <span className="font-mono text-xs text-success flex items-center gap-1.5 mt-1">
              <ShieldCheck className="w-3.5 h-3.5" aria-hidden="true" />
              Campus Network Online
            </span>
          </div>

          <div className="flex flex-col gap-2 text-xs text-dark-on-surface-variant">
            <span className="font-mono text-dark-on-surface uppercase">Categories</span>
            {categories.slice(0, 4).map((c) => (
              <Link key={c.id} to={`/category/${c.slug}`} className="hover:text-dark-on-surface">
                {c.name}
              </Link>
            ))}
          </div>

          <div className="flex flex-col gap-2 text-xs text-dark-on-surface-variant">
            <span className="font-mono text-dark-on-surface uppercase">Marketplace</span>
            <Link to="/browse" className="hover:text-dark-on-surface">Browse All</Link>
            <Link to={isAuthenticated ? '/sell' : '/login?redirect=/sell'} className="hover:text-dark-on-surface">
              Sell an Item
            </Link>
            <Link to={isAuthenticated ? '/inbox' : '/login?redirect=/inbox'} className="hover:text-dark-on-surface">
              Campus Chatroom
            </Link>
          </div>

          <div className="flex flex-col gap-2 text-xs text-dark-on-surface-variant">
            <span className="font-mono text-dark-on-surface uppercase">Campus Access</span>
            <span>@heritageit.edu.in Verified</span>
            <span>Zero Listing Fees</span>
            <span>In-Person Campus Meetup</span>
          </div>
        </div>
      </footer>
    </div>
  );
}

function PreviewCardsPanel({
  title,
  items,
  onSelect,
}: {
  title: string;
  items: Listing[];
  onSelect: (id: string) => void;
}) {
  return (
    <div className="w-full rounded-lg bg-dark-surface-container-lowest border border-dark-outline-variant p-gutter-lg">
      <div className="flex flex-wrap items-center justify-between gap-2 mb-4">
        <h3 className="font-title text-base font-semibold text-dark-on-surface">{title}</h3>
        <Link to="/browse" className="font-mono text-xs text-dark-primary hover:underline">
          Browse all →
        </Link>
      </div>
      {items.length === 0 ? (
        <p className="text-sm text-dark-on-surface-variant">No listings in this group yet.</p>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-3 gap-gutter-md">
          {items.map((item) => (
            <div
              key={item.id}
              className="p-gutter-md rounded-md bg-dark-surface-container-low border border-dark-outline-variant flex flex-col justify-between gap-3"
            >
              <div>
                <span className="font-mono text-xs text-dark-primary tabular-nums">
                  {item.category_name.toUpperCase()} • {formatInr(item.price_inr)}
                </span>
                <h4 className="font-title text-sm font-semibold text-dark-on-surface mt-1">
                  {item.title}
                </h4>
                <p className="text-xs text-dark-on-surface-variant mt-1 line-clamp-2">
                  {item.description}
                </p>
              </div>
              <button
                type="button"
                onClick={() => onSelect(item.id)}
                className="w-full py-2 rounded bg-dark-surface-container-high border border-dark-outline-variant text-dark-on-surface font-mono text-xs hover:border-accent flex items-center justify-center gap-1.5"
              >
                <MessageSquare className="w-3.5 h-3.5" aria-hidden="true" />
                <span>View & Buy</span>
              </button>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}

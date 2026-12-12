# UniTrade — UI Design & Architecture Specification

> **Target Platform / Agent:** Antigravity
>
> **Project Name:** UniLoop (The HITK Student Marketplace)
>
> **Aesthetic Direction:** Warm Campus Editorial, Soft Minimalist, Modern Academic Trust

## 1. Visual Identity & Color System

The color palette is anchored in a warm cream canvas paired with a deep burgundy/maroon primary brand color, evoking collegiate heritage blended with modern, clean UI cards.

### Core Palette

| Token Name | Hex Code | Usage | 
| ----- | ----- | ----- | 
| `--bg-canvas` | `#F9F5F3` | Main app background canvas (Warm Alabaster / Cream) | 
| `--bg-surface` | `#FFFFFF` | Primary card backgrounds, modals, input fields | 
| `--bg-surface-muted` | `#F3ECE9` | Subtle containers, hover states, secondary pill backgrounds | 
| `--brand-primary` | `#7A1C24` | Primary CTAs, active navigation pills, brand logo, key accents | 
| `--brand-primary-hover` | `#5E141B` | Hover state for primary buttons | 
| `--brand-tint` | `#F4E6E7` | Soft burgundy tint for section label pills & subtle highlights | 
| `--text-primary` | `#23191A` | Headings, primary body copy, prices | 
| `--text-secondary` | `#6E5D5F` | Subtitles, metadata (year/department), timestamps | 
| `--text-muted` | `#9E8E90` | Input placeholders, disabled states | 
| `--border-subtle` | `#E8DFDC` | Card outlines, dividers, input borders | 

### Semantic Status Badges

* **Available Badge:** Background `#E3F1E8`, Text `#266B43` (Soft Sage Green)

* **Sold Badge:** Background `#F7E4E6`, Text `#9E2A35` (Muted Rose/Crimson)

* **Unread Counter:** Background `#7A1C24`, Text `#FFFFFF` (Circular pill)

* **Department / Tag Pill:** Background `#F3ECE9`, Text `#4A3B3D`

## 2. Typography

Use a clean geometric sans-serif font family (`Plus Jakarta Sans` or `Inter`) paired with a handwritten script accent font (`Caveat` or `Kalam`) for warm campus callouts.

* **Primary Font:** `'Plus Jakarta Sans', 'Inter', sans-serif`

* **Accent Script Font:** `'Caveat', cursive` (Used for hero annotation *"Good things find their next home ♡"* and footer note *"A greener campus, one exchange at a time ♡"*)

### Type Scale

* **Hero Headline:** `40px` / `2.5rem`, Weight `800` (ExtraBold), Line-height `1.15`, Tracking `-0.02em`, Color `#7A1C24`

* **Page / Section Title:** `24px` / `1.5rem`, Weight `700`, Color `#23191A`

* **Card Title:** `16px` / `1rem`, Weight `700`, Color `#23191A`

* **Price Tag:** `18px` / `1.125rem`, Weight `800`, Color `#7A1C24` (Uses `₹` Rupee symbol)

* **Body / Description:** `14px` / `0.875rem`, Weight `400`, Line-height `1.5`, Color `#4A3B3D`

* **Metadata / Captions:** `12px` / `0.75rem`, Weight `500`, Color `#6E5D5F`

## 3. Elevation, Borders & Spacing

* **Border Radius:**

  * Main Containers & Modals: `20px`

  * Product Cards & Category Tiles: `16px`

  * Buttons & Form Inputs: `10px` (or `9999px` pill for search bars & status tags)

* **Shadows:**

  * Card Default: `0 4px 20px -2px rgba(35, 25, 26, 0.04)`

  * Card Hover: `0 10px 25px -4px rgba(122, 28, 36, 0.08)`

* **Borders:** `1px solid #E8DFDC` on all white surface cards to maintain crisp separation against the `#F9F5F3` canvas.

## 4. Global Navigation Bar

* **Layout:** Full-width top bar (`height: 72px`), transparent or `#F9F5F3` background with subtle bottom border.

* **Left Cluster:**

  * **Brand Logo:** Circular interlocking loop icon in `#7A1C24` + bold `"UniLoop"` wordmark (`20px`, `#7A1C24`).

  * **Nav Links:** `Marketplace`, `Messages` (with inline `#7A1C24` badge `3`), `My Activity`, `About`.

* **Right Cluster:**

  * **Global Search Bar:** Pill-shaped (`border-radius: 9999px`), white background (`#FFFFFF`), border `1px solid #E8DFDC`, leading search icon, placeholder `"Search for books, kits, or more..."`.

  * **Notification Bell:** Outline icon with dropdown caret.

  * **User Avatar:** `36px` circle in `#7A1C24` with white initials (`RK`).

## 5. Page-by-Page Component Breakdown

### A. Homepage (`/`)

1. **Hero Banner:**

   * Split layout inside a rounded container (`24px` radius) with a soft warm gradient (`#F9F5F3` fading into a watercolor/illustrated campus clocktower graphic on the right).

   * **Left Content:**

     * Headline: `"Buy. Sell. Keep it in the loop."` (`#7A1C24`)

     * Subheadline: `"The HITK marketplace for students, by students."` (`#4A3B3D`)

     * CTA Group: Primary button `"Browse Listings →"` (`#7A1C24` fill) + Secondary button `"Sell Something"` (white fill, `#7A1C24` border/text).

   * **Right Decorative Callout:** Handwritten script note with curved arrow pointing to the campus illustration: *"Good things find their next home ♡"*.

2. **Search & Filter Bar:**

   * Wide white search input (`"Search for items..."`) paired on the right with a category dropdown (`"All Categories ⌄"`).

3. **Recently Added Grid:**

   * Header: Star icon + `"Recently Added"` on the left; `"View all →"` link in `#7A1C24` on the right.

   * **4-Column Product Card Grid:**

     * **Image Container:** `4:3` aspect ratio, `12px` inner radius, floating white circular wishlist heart button (`top-right`), floating `"Available"` green pill badge (`bottom-left`).

     * **Card Footer:** Product Title (`15px`, Bold), Price in `#7A1C24` (`₹800`), and Student Metadata (`1st Year • CSE`).

4. **Categories Strip:**

   * White rounded container housing a 7-column horizontal grid of square category tiles (`border: 1px solid #E8DFDC`, `radius: 14px`, burgundy line-art icons):

     * *Hostel Essentials, Drawing Kits, Lab Essentials, Books, Electronics, Cycles, Misc.*

### B. Listing Details (`/listing/:id`)

* **Top Bar:** `"← Back to Listings"` link on left; Bookmark & Share icon buttons on right.

* **2-Column Split Layout (`55% / 45%`):**

  * **Left (Media Gallery):** Vertical thumbnail strip (`4` stacked `64x64px` thumbnails with active burgundy border) beside a large primary rounded product image.

  * **Right (Product Info):**

    * Title (`24px` Bold, e.g., `"Wildcraft Backpack"`).

    * Price (`26px` ExtraBold `#7A1C24`, `"₹1,200"`) aligned horizontally with `"Available"` green badge.

    * Metadata rows with icons: Graduation/Year icon (`2nd Year • IT`), Shield/Check icon (`Good Condition`).

    * Description paragraph (`#4A3B3D`).

    * Full-width primary CTA button: `"Message Seller"` with chat bubble icon (`#7A1C24` fill).

### C. Create Listing (`/sell`)

* **2-Column Form Card:**

  * **Left Column (Media Upload):** Large dashed-border dropzone (`2px dashed #D8C9C6`, `radius: 16px`, `#FAF7F6` background) with centered cloud-upload icon, `"Click to upload images"` bold text, and `"(or drag and drop)"` subtext.

  * **Right Column (Details Form):**

    * `Title *` (Text input, placeholder `"e.g. Casio Calculator"`)

    * `Category` (Select dropdown, `"Select Category"`)

    * 2-Column split row: `Price (₹) *` (`"e.g. 1200"`) and `Condition` (`"Select Condition"`)

  * **Bottom Full-Width Row:**

    * `Description` textarea (`"Tell us more about the item..."`)

    * Right-aligned submit button: `"Create Listing →"` (`#7A1C24`).

### D. Chat Interface (`/messages`)

* **Split-Pane Messaging Layout (`35%` Sidebar / `65%` Thread):**

  * **Left Sidebar (`Messages`):**

    * Header with `"Messages"` title and compose icon.

    * Conversation list items: `44px` square product thumbnail, Title, timestamp (`2m`, `1h`), last message snippet, and circular `#7A1C24` unread count badge (`1`). Active conversation highlighted with `#F4E6E7` background.

  * **Right Thread Panel:**

    * **Thread Header:** Product thumbnail, title (`"Wildcraft Backpack"`), price (`₹1,200`), and three-dot menu icon.

    * **Message Stream:**

      * Incoming bubbles: White background (`#FFFFFF`), `1px solid #E8DFDC`, rounded corners (`16px`, sharp bottom-left), timestamp below.

      * Outgoing bubbles: Soft blush/burgundy tint (`#F2D8DA`), dark text (`#23191A`), rounded corners (`16px`, sharp bottom-right), timestamp + double-checkmark below.

    * **Composer Bar:** Bottom bar with paperclip attachment icon, rounded text input (`"Type a message..."`), and square burgundy send button (`#7A1C24`).

### E. My Activity Dashboard (`/activity`)

* **Sidebar + Main Content Layout:**

  * **Left Navigation Rail:** Vertical menu (`My Activity` active pill in `#7A1C24` with white text, `My Listings`, `My Conversations`, `Saved Listings`, `Profile Settings`).

  * **Main Dashboard Area:**

    * **Header Row:** `"My Activity"` title + subtitle on left; User profile chip (`RK` avatar, `"Rajarshi Karmakar"`, `"2nd Year • CSE"`) on right.

    * **3 Stat Cards:** Equal-width cards with soft burgundy circular icons, large bold numbers (`3 My Listings`, `5 Conversations`, `7 Saved Items`).

    * **2-Column Sub-Lists:**

      * `My Listings` (Item rows with thumbnail, price, `Available`/`Sold` pill, and edit icon).

      * `Recent Conversations` (User/item rows with timestamp and unread indicator).

### F. Authentication Pages (`/login`, `/register`)

* **Split Card Layout (`45%` Artwork / `55%` Form):**

  * **Left Panel:** Full-bleed warm watercolor illustration of the HITK campus clocktower framed by lush greenery and warm cream sky.

  * **Right Panel (Form):**

    * **Login:** `"Welcome back!"` heading, `"Log in to your UniLoop account"` subtitle, `Email address` (`you@college.ac.in`), `Password` (masked dots), `Remember me` checkbox + `Forgot password?` burgundy link, `"Log in"` primary button, `"or"` divider, `"Continue with Google"` outline button.

    * **Sign Up:** `"Create your account"` heading, `Full name`, `Email address`, `Password`, Terms & Privacy checkbox, `"Sign up"` primary button, `"Already have an account? Log in →"` footer link.

## 6. Responsive & Mobile Rules

* **Breakpoint (`< 768px`):**

  * Top navbar collapses links into a right-aligned hamburger menu (`☰`), keeping only the `UniLoop` logo visible on the left.

  * Hero buttons stack vertically (`100%` width).

  * Product grids shift from `4 columns` to `2 columns` (or `1 column` on small viewports `< 420px`).

  * Chat interface switches from split-pane to single-view stack (Thread list → Fullscreen chat thread with back arrow).
# YatraPulse — Marketing & Growth Strategy

**Working document · 4 December 2026**  
**Product:** Nepal hospitality discovery and social updates  
**Stage:** Pre-launch / pilot planning

---

## 1. Executive summary

YatraPulse aims to help tourists and locals discover Nepal's cafes, restaurants, hotels, homestays and similar places, and connect with businesses directly. It is **not** a booking or delivery platform.

The proposed growth strategy is to:

1. Start in **one concentrated geographic area** with useful, accurate listings.
2. Invite a small number of relevant businesses to review or claim their pages.
3. Help participating businesses publish accurate profiles and useful updates.
4. Bring in local visitors and tourists through community partnerships, organic content and, if desired, small Meta advertising tests.
5. Measure whether users find useful places and businesses remain active before expanding.

**First proposed milestone:** A controlled pilot involving approximately **20–30 businesses**. This is a planning target, not an estimate of guaranteed participation.

> **Important:** The app is not yet ready for a public launch or an invitation campaign. Security, importer safety, pagination, claims, reports and end-to-end testing are outstanding. See [Production Readiness Review](PRODUCTION_READINESS_REVIEW.md).

---

## 2. Goals and non-goals

### Primary goals

- Help visitors find relevant nearby places quickly.
- Give participating businesses a straightforward way to keep their information current and publish updates.
- Create enough useful, trustworthy activity in the pilot area for users to return.
- Learn whether the product is valuable to both visitors and businesses.

### Non-goals for this pilot

- Process bookings, deliveries or payments.
- Claim that every listing is verified.
- Grow across the whole country before the pilot works.
- Maximize downloads or ad clicks without measuring useful actions.
- Promise permanent free hosting, permanent free service, or outcomes that have not been agreed and tested.

### Current budget principle

The product has a **$0/month hosting target** while usage is small. That is a goal, not a guarantee: providers have limits and their terms can change. **Meta ads, optional printing, travel and outreach time are separate expenses.** Paid advertising is optional; an organic-only pilot is possible.

---

## 3. Who we are serving

| Audience | Need | Initial value proposition | How to reach them |
|---|---|---|---|
| Local visitors | Find a nearby place that fits their needs | “Explore nearby places and useful local updates.” | Community pages, local creators, business partners, word of mouth, optional Meta ads |
| Domestic travellers | Find places in a town or neighbourhood they are visiting | “See places and amenities around your destination.” | Travel communities, local creators, shared guides and partner recommendations |
| International tourists | Find practical details and contact a place directly | “Discover local hospitality places, then contact them directly.” | Hostels, travel creators, tourist-facing partners and useful English-language content |
| Hospitality businesses | Keep details accurate and reach prospective customers | “Review your listing and share updates with people exploring your area.” | Individual outreach, in-person visits and business referrals |

These are **hypotheses**, not validated customer segments. Ask actual users what problem they have before deciding which audience to prioritize.

### Positioning

**Working positioning:**

> A local discovery platform for exploring Nepal's hospitality places, their amenities and business updates—with direct contact rather than an in-app booking process.

We can position YatraPulse as a **complementary discovery option**, rather than claim Google Maps lacks capabilities without verifying them. Avoid claims such as “more accurate,” “live right now,” “verified,” “free forever” or “the best” unless they are accurate, supportable and consistent with the current product.

---

## 4. Choose the first pilot area

Select **one neighbourhood or compact area** where the founder has reliable access to businesses. Butwal may be a practical choice if it is where the founder has relationships; Lakeside in Pokhara or Thamel in Kathmandu are other possibilities. The pilot location is **not yet decided**.

Score candidates on:

1. Existing business relationships and the ability to follow up in person.
2. Density of relevant cafes, restaurants and hospitality businesses.
3. Presence of enough local visitors or travellers to test discovery.
4. Availability and quality of usable listing data.
5. Ease of keeping information up to date.
6. Founder time and travel costs.

**Decision record:**

- Selected area: **To be decided**
- Why this area: **To be recorded**
- Primary initial audience: **To be decided**
- Initial business target: **20–30 invited**, subject to capacity and outreach rules
- Pilot duration: **4 weeks**, adjustable based on readiness and response

Do not move to a larger area merely because many listing records exist. A smaller set of accurate listings with engaged owners is more useful than a large, stale catalogue.

---

## 5. Readiness gates before inviting businesses

The app must be sufficiently safe and usable before people rely on it. The following are gates, not optional marketing tasks:

### Security and data

- [ ] Test database migrations, authentication, RLS, direct Supabase access and ownership controls with real test accounts in staging.
- [ ] Secure and test image Storage, or disable image uploads for the pilot.
- [ ] Fix pagination and test location, distance and category filters.
- [ ] Fix the importer so re-importing cannot erase a business owner or claim.
- [ ] Validate listing inputs and test practical spam and rate-limit protections.
- [ ] Verify that service-role keys are never present in browser code.

### Business onboarding and trust

- [ ] An owner can open a listing, sign in and submit a claim without getting stuck.
- [ ] An authorized operator can review, approve or reject requests using a safe process; verification steps are documented and actually performed.
- [ ] Listings are clearly labelled **unclaimed**, **claimed**, or **verified** only when the underlying state supports that label.
- [ ] A business or visitor can report an error; an operator can receive, review and resolve it.
- [ ] Give businesses a clear contact channel and a way to request correction or removal.
- [ ] Add an appropriate privacy notice and terms; review applicable privacy, outreach and advertising requirements with suitable local advice.

### Usability and operations

- [ ] Test on representative mobile devices and slow connections.
- [ ] Handle unavailable services and failed requests with clear messages and retry options.
- [ ] Prepare a way to back up data, respond to incidents and manage support.
- [ ] Confirm maps, search, Auth, email and hosting provider policies, capacity and costs for the planned pilot.

**Do not advertise or invite people until these gates are met or the relevant unfinished feature is intentionally disabled.**

---

## 6. Listing-data and contact sourcing policy

The founder proposed obtaining contacts from publicly available internet sources. Treat that as a **candidate sourcing method**, not automatic permission to scrape, republish or market to everyone.

### Before collecting or using data

1. Identify the original source and the exact data fields to use.
2. Review that source's terms, licensing, rate limits and any restrictions on automated access, storage, redistribution and marketing.
3. Obtain permission or use an appropriately licensed source where required. Do not bypass technical or access controls.
4. Review applicable privacy and electronic-marketing rules for the business location, message recipient and channel; the rules can differ for email, phone, WhatsApp and platform messages. Seek local advice when needed.
5. Decide what notice, consent or other lawful basis applies **before** outreach. A public contact detail alone does not establish permission to send marketing messages.
6. Keep only data needed for the pilot, protect it, define a retention period and provide an easy way to correct or remove it.

### Suggested record for each prospect

- Business name, category and locality.
- Listing URL or internal identifier, if an accurate listing exists.
- Contact person/role only when relevant and lawfully obtained.
- Contact channel and a reference to the source or permission.
- Outreach eligibility or consent status, where applicable.
- Invitation date, response, next agreed action and owner of follow-up.
- **Do-not-contact / opt-out status.**

Avoid collecting personal phone numbers, private information or sensitive details that are not needed. Do not import a prospect into an email/WhatsApp marketing tool without considering that tool's terms, privacy and permissions. Never send repeated or automated bulk outreach without a lawful and respectful basis.

---

## 7. Business acquisition and onboarding

### 7.1 Identify potential partners

Build a small initial list of businesses relevant to the area and audience. Prioritize places where the team can verify the basic information or has an existing relationship.

Before contacting a business:

- Check whether the listing is accurate and whether the business already has a verified representative.
- Avoid duplicates.
- Check the data/contact source and outreach eligibility.
- Identify a clear next action: review a listing, talk to the founder, or request a claim.

### 7.2 Outreach sequence

**Step 1 — Personal introduction.** Use a channel the business has made available for such contact, where permitted. Keep the message short and relevant.

**Step 2 — Demonstrate the listing.** Show the actual page and explain that an unclaimed listing is not yet verified. Avoid telling a business its listing already exists if it does not.

**Step 3 — Review and claim.** Invite the representative to submit a request or ask for a correction/removal. Verify ownership through a documented procedure rather than trusting a self-declared phone number alone.

**Step 4 — Help them activate.** With permission, guide them through correcting contact details, location, amenities and a first useful update.

**Step 5 — Follow up only appropriately.** Ask for feedback. Honor opt-outs immediately and do not continue contacting someone who declines.

### 7.3 Sample initial message

> Hello! I’m [name], working on YatraPulse, a platform for discovering hospitality places in Nepal.
>
> We’re running a small pilot in [area]. I’d love to show you how your business could appear to people exploring the area and hear whether it would be useful.
>
> [If an actual listing exists and using this claim is appropriate: We have a basic, unclaimed page for [business name]. You can review it here: [listing link].]
>
> Participation in the pilot is free. Would you be open to a short conversation? If you’d rather not be contacted again, please let me know.

Use placeholders only after confirming the business name and link. Do not imply endorsement, verification, previous permission or a guaranteed customer outcome.

### 7.4 Sample correction/removal response

> Thank you for letting us know. I’m sorry the information was incorrect. We’ll review your request and follow up through [agreed channel]. If you prefer not to be contacted again, we’ll record that as well.

Set a response target only when you have the capacity to meet it. Keep an internal record of the action and date.

### 7.5 Business activation checklist

A pilot business is considered **activated** only when it has:

- [ ] A reviewed listing with correct name and location.
- [ ] A working, permissioned contact method, if displayed.
- [ ] An accurate category and relevant amenities.
- [ ] A successfully approved owner/representative if they want to manage the page.
- [ ] At least one useful update, if the posting feature is enabled and stable.

A claim request by itself is not proof of ownership or activation.

---

## 8. Visitor acquisition

### 8.1 Organic channels first

Create useful content that stands alone even if someone does not sign up:

- Short local-area guides: “Cafes within a short distance of [landmark].”
- Practical discovery themes: Wi-Fi, vegetarian options, mountain views or other amenities **only when listing data is accurate**.
- Business spotlights featuring a participating business with its permission.
- “What’s happening this week” posts, checked for date and accuracy.
- Founder updates asking local people what information they need before visiting a place.

Use real screenshots only after the interface represents the experience accurately. Secure permission for business names, photos and testimonials when needed. Avoid creating fictitious reviews or implying endorsements.

### 8.2 Local partnerships

Potential partners include participating cafes, hostels, local tourism groups, community pages and travel creators. Begin with conversations rather than a large partnership program.

Possible collaboration:

- A business shares its own listing with customers.
- A creator visits and independently shares a local discovery guide.
- A partner provides feedback on missing or inaccurate listings.
- A hostel or visitor centre links to a genuinely useful guide, if available.

If a partner receives payment or another benefit, make any required sponsorship disclosures and follow platform rules.

### 8.3 QR material — optional later

A printable QR code at a participating business could link to that business’s page or a curated area page. **QR generation is not yet implemented in the app.** A QR code should only be used with the business's permission, point to an accessible working page, and include a readable URL as an alternative. Printing is optional and may have a cost.

---

## 9. Meta / Facebook and Instagram advertising

Paid campaigns are optional and require a budget separate from hosting. Start only after the visitor experience and measurement are ready.

### Objective of the first test

Find out whether a relevant local audience will **use** YatraPulse to discover a place—not merely click an ad.

### Initial experiment

- **Area:** the selected pilot area or the audience most relevant to it.
- **Duration:** a short, founder-approved test, for example 7 days.
- **Budget:** set an explicit maximum the founder is comfortable losing. No default spending is assumed.
- **Creative A:** nearby discovery: “Explore places near you.”
- **Creative B:** practical needs: “Find places with the amenities you care about.” Only show amenities available and supported by accurate listings.
- **Destination:** a working, mobile-friendly area page or discovery page with appropriate content.
- **Primary outcome:** a meaningful action such as opening a place profile, rather than impressions alone.

Test one major creative/message difference at a time where the budget and platform setup allow. Small pilot numbers can be noisy; treat results as directional and avoid declaring a winner from very few actions.

### Advertising safeguards

- Review Meta's current advertising, data and targeting rules before running campaigns.
- Avoid uploading scraped contact lists or creating custom audiences from them without a valid permission/legal basis and compliance with Meta's rules.
- Avoid misleading claims about verified listings, live updates, distance, price or availability.
- Do not install tracking pixels or transmit personal data before reviewing notice, consent requirements, platform rules and minimization. Basic aggregate measurement may be sufficient for the initial pilot.
- Establish spend caps and check campaign delivery and landing-page health daily during a small test.

### Example ad copy

**Ad A — local discovery**

> Looking for somewhere nearby? Explore cafes and restaurants in [area] on YatraPulse.
>
> **Action:** Explore places

**Ad B — amenity-led discovery**

> Looking for Wi-Fi or vegetarian options? Explore places in [area] and check their listed amenities.
>
> **Action:** Explore places

These are drafts. Confirm each statement matches the app and the accuracy of local data before publishing.

---

## 10. Pilot metrics and measurement

Measure both sides of the platform, but collect the minimum needed. The current code does **not** implement a complete analytics system; these are proposed measures, not existing dashboards.

### Business funnel

| Metric | Definition | Why it matters |
|---|---|---|
| Eligible businesses identified | Relevant prospects whose source and contact eligibility have been reviewed | Prevents treating every scraped record as a valid lead |
| Businesses contacted | Unique eligible businesses sent a first invitation during the period | Outreach volume |
| Responses | Unique contacted businesses that reply | Relevance of message and channel |
| Claim requests | Unique contacted businesses that submit a claim request | Interest; not proof of ownership |
| Approved claims | Unique requests approved after the defined verification process | Onboarding effectiveness and trust |
| Activated businesses | Businesses satisfying the activation checklist | Quality of onboarding |
| Active businesses | Activated businesses that perform a defined useful action during the period, such as publishing an update | Ongoing participation |

Calculate rates using clearly specified cohorts, for example **responses ÷ businesses contacted** in the same invitation cohort. Track opt-outs and removals as operational signals; do not repeatedly contact those who opt out.

### Visitor funnel

| Metric | Definition | Why it matters |
|---|---|---|
| Discovery visitors | People who reach the discovery page; implementation must define unique counting without unnecessary personal data | Audience reached |
| Place-profile opens | Visitors who open at least one listing | Discovery relevance |
| Contact or directions actions | Visitors who select a call, WhatsApp or directions action | Indicates intent, not a completed call or visit |
| Saved-place actions | Signed-in visitors who successfully save a place | Potential repeat-use signal |
| Returning visitors | Visitors who return in a clearly defined period, if privacy-respecting measurement supports it | Whether the product has continuing value |

For each metric, document the event definition, time window, source and privacy implications. An action is not proof that a business received a customer.

### Advertising efficiency

- **Cost per place-profile opener** = ad spend ÷ number of attributed visitors who opened a place profile, where attribution is available and appropriate.
- **Cost per meaningful action** = ad spend ÷ attributed visitors who completed the chosen action.
- For a very small test, discuss actual counts and uncertainty. Attribution is imperfect; some users may arrive later or on another device.

### Learning questions

At the end of each week, ask:

1. Which businesses responded and why?
2. Where did claimants get stuck?
3. Are listing details and contact links accurate?
4. Do visitors open listings and take a useful action?
5. Are errors, reports, opt-outs or support requests being handled?
6. Is there evidence of repeat value, not just initial curiosity?

---

## 11. Four-week pilot plan

The timeline begins **after** the readiness gates in section 5. It is a proposed schedule, not a commitment to launch on a particular date.

### Week 1 — Prepare and recruit

- Choose the area and define the visitor segment.
- Confirm sources, data rights and outreach rules.
- Prepare and manually check a small set of listings.
- Contact a first small group of eligible businesses individually.
- Record objections, opt-outs and technical issues.

### Week 2 — Onboard and improve

- Verify and approve genuine claims through the documented process.
- Help interested businesses review details and publish a useful update if supported.
- Observe participants using the app on their own phones.
- Fix high-impact blockers before increasing outreach.

### Week 3 — Invite visitors

- Share a small number of useful, accurate local guides or business spotlights.
- Ask participating businesses or partners whether they want to share their pages.
- Optionally run the founder-approved Meta experiment with a capped budget.
- Monitor functional errors, incoming reports and visitor actions.

### Week 4 — Evaluate and decide

- Review the business and visitor funnels, support burden and data quality.
- Speak to a few participating businesses and visitors; ask what did and did not work.
- Decide whether to **iterate in the same area**, **pause and repair**, or **expand cautiously**.

### Pilot decision criteria

Do not use arbitrary growth targets as a substitute for product readiness. Before expanding, look for:

- No unresolved critical security or privacy issues.
- Reliable claim and correction handling within the team's actual capacity.
- Accurate listings and working contact links.
- Evidence that some businesses find updates worthwhile and some visitors complete meaningful discovery actions.
- Acceptable operating cost, support workload and provider usage.

---

## 12. Risks and mitigation

| Risk | Possible effect | Mitigation |
|---|---|---|
| Weak business participation | Few updates and stale information | Start with relationships, offer hands-on help, learn why people decline |
| Scraping or contact misuse | Legal, platform or trust problems | Review rights and outreach basis, minimize data, honor opt-outs |
| Wrong contact or location | Users visit or contact the wrong business | Validate information, label unclaimed listings and respond to corrections |
| False claims or spam | Loss of business and visitor trust | Verify claims, restrict permissions, moderate and retain an audit trail |
| Public launch before security testing | Exposed or modified user data | Complete readiness gates and role-based staging tests |
| Too little visitor demand | Businesses see no value | Validate audience needs before scaling acquisition |
| Paid ads generate clicks but not useful activity | Marketing money wasted | Measure downstream actions and use a strict budget cap |
| Provider limits or outages | Poor experience or unexpected costs | Check current provider terms, monitor usage and plan fallback options |
| Promises exceed the product | Disappointment and reputational damage | Advertise only tested, currently available features |

---

## 13. Decisions needed from the founder

1. **Where should the pilot begin?** Butwal, Pokhara, Kathmandu, or another specific neighbourhood?
2. **Who is the first visitor audience?** Local residents, domestic travellers, international tourists, or a defined combination?
3. **How much time can be spent verifying businesses and responding to reports?**
4. **Is there an optional ad budget?** If yes, what maximum amount and currency?
5. **Where will listing and business contact data come from?** What permission, licence or source terms apply?
6. **What is the pilot offer?** Is participation free for the pilot only, and what can honestly be said about future pricing?
7. **Which features must be ready for the pilot?** For example, claims and accurate listings may be essential; public boards or image uploads could be postponed.

## 14. Immediate next actions

1. Select a pilot area and a first audience.
2. Close the security, importer and core discovery blockers in the production-readiness review.
3. Define and test the claim-verification and report-handling processes.
4. Review a small sample of the proposed data source and outreach permissions before importing or contacting anyone.
5. Set up a simple privacy-respecting tracking sheet and run a limited pilot.

**This document is a working strategy, not legal advice or a promise of growth.** It should be updated as the product and pilot results change.

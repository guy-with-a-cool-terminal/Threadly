import { useEffect } from "react";
import { Link, useLocation } from "react-router-dom";
import {
  Archive,
  AtSign,
  FileText,
  Inbox,
  MessagesSquare,
  Paperclip,
  PenLine,
  Reply,
  Search,
  Send,
  ShieldAlert,
  Smartphone,
  Star,
  Zap,
} from "lucide-react";
import { Logo } from "../components/Logo";
import { ThemeToggle } from "../components/ThemeToggle";
import { CONTACT_EMAIL, PRICE_KES, PRICE_NOTE, getStartedHref, getStartedLabel } from "../lib/site";
import "./landing.css";

// Copy follows the research in reports/ (kept out of git): Kenyan buyers say
// "official email" and "company email", worry about looking like a scam,
// about dollar billing on a card, and about mail landing in spam. Local
// hosts are far cheaper per mailbox, so this page sells the setup and the
// result, not the price.

const price = PRICE_KES.toLocaleString("en-KE");

const REASONS = [
  {
    title: "Customers know it's really you",
    text: "A message from sales@yourbusiness.co.ke reads as your business. The same message from a free Gmail address makes people wonder if it's a scam.",
  },
  {
    title: "Your mail reaches the inbox",
    text: "We set up SPF, DKIM and DMARC, the records other mail services check before they trust a message. Skipping them is the usual reason business mail ends up in spam.",
  },
  {
    title: "The address stays with the business",
    text: "Mailboxes belong to your company, not to one person. When someone leaves, the address and its mail stay where they are.",
  },
];

const INCLUDED = [
  {
    icon: AtSign,
    title: "Addresses on your domain",
    text: "One for each person, like jane@yourbusiness.co.ke, or shared ones like sales@ and info@.",
  },
  {
    icon: ShieldAlert,
    title: "Scam warnings",
    text: "Incoming mail is checked for common fraud signs, like a sender pretending to be a company they are not. Risky messages get a clear warning before you reply or pay.",
  },
  {
    icon: MessagesSquare,
    title: "Conversations kept together",
    text: "Replies are grouped with the message they answer, so a whole back-and-forth reads top to bottom.",
  },
  {
    icon: Zap,
    title: "New mail appears on its own",
    text: "Messages show up in the open inbox as they arrive. There is nothing to refresh.",
  },
  {
    icon: Search,
    title: "Search, folders and drafts",
    text: "Find any conversation, star what matters, save a draft for later and set your signature once.",
  },
  {
    icon: Smartphone,
    title: "Made for your phone",
    text: "Open it in your phone's browser, or add it to your home screen on Android or iPhone. No app to install.",
  },
];

const COMPARE = {
  columns: ["Threadly", "Google Workspace or Microsoft 365, bought direct", "Email from a web hosting package"],
  rows: [
    { label: "Who sets up your domain", cells: ["We do", "You do", "Usually you, from instructions"] },
    { label: "Billed in", cells: ["Kenya shillings", "US dollars, on a card", "Kenya shillings"] },
    { label: "Price per mailbox", cells: [`KES ${price} a month`, "From about USD 6 to 7 a month", "Often bundled with hosting"] },
    { label: "Inbox", cells: ["Threaded inbox built for phones", "Gmail or Outlook", "Basic webmail"] },
  ],
};

const SETUP_STEPS = [
  {
    title: "Send us your domain",
    text: "Tell us the domain you already own and who needs an address. No domain yet? We'll tell you where to register one.",
  },
  {
    title: "We set up and test the records",
    text: "We add the mail records to your domain and wait until every one checks out before any mail is sent.",
  },
  {
    title: "Your team signs in",
    text: "Each person gets their own login. They open Threadly in a browser or on their phone and start sending.",
  },
];

const DNS_RECORDS = [
  { type: "MX", name: "@", value: "inbound mail server" },
  { type: "TXT", name: "send", value: "v=spf1 include:… ~all" },
  { type: "TXT", name: "mail._domainkey", value: "p=MIGfMA0GCSqGSIb3…" },
  { type: "TXT", name: "_dmarc", value: "v=DMARC1; p=none;" },
];

export const FAQS = [
  {
    q: "Do I need to be technical?",
    a: "No. We add the records to your domain and check they work. All your team does is sign in.",
  },
  {
    q: "Can I use the domain I already have?",
    a: "Yes. Threadly works with the domain you already own, whether it ends in .co.ke, .com or something else. It stays registered to you.",
  },
  {
    q: "Will my website keep working?",
    a: "Yes. Mail records sit alongside your website's records. Your site stays exactly where it is.",
  },
  {
    q: "Will my emails go to spam?",
    a: "We set up SPF, DKIM and DMARC on every domain, which is what mail services like Gmail and Outlook check first. No provider can promise every message lands in the inbox, but missing records are the most common cause of spam, and you won't have that problem.",
  },
  {
    q: "What happens when someone leaves the company?",
    a: "The mailbox belongs to your business. Tell us and we'll reset the password, so the address and its mail stay with you.",
  },
  {
    q: "Why a monthly price instead of a one-time setup fee?",
    a: "Setup is included, so there is nothing to pay up front. The monthly price covers keeping your mail running: storing and delivering it, keeping your domain's records working, checking incoming mail for scams, and someone to ask when you need help.",
  },
  {
    q: "How many mailboxes can I have?",
    a: `As many as you need. Each person gets their own login, and each mailbox is KES ${price} a month.`,
  },
  {
    q: "Can other businesses on Threadly see my mail?",
    a: "No. Each mailbox has its own login, and mail is only ever returned to the mailbox it belongs to.",
  },
];

// An illustration of the real inbox layout (folders, thread list, reading
// pane, reply box), drawn with the app's own tokens so it matches the
// product in both light and dark mode. Hidden from screen readers: the
// copy around it says the same thing in words.
function InboxIllustration() {
  const threads = [
    { from: "Wanjiru Kamau", subject: "Quote for 40 units", snippet: "Thanks for the quick turnaround. Can we…", time: "9:41", unread: true, active: true, initials: "WK" },
    { from: "Otieno & Sons", subject: "Delivery confirmed", snippet: "The order left our warehouse this morning.", time: "8:15", unread: true, initials: "OS" },
    { from: "Amina Hassan", subject: "Re: Invoice INV-0192", snippet: "Payment sent, please confirm on your end.", time: "Yesterday", initials: "AH" },
    { from: "Brian Mwangi", subject: "Meeting on Thursday", snippet: "Does 10am still work for everyone?", time: "Mon", initials: "BM" },
  ];
  return (
    <div className="lp-app" aria-hidden="true">
      <div className="lp-app-bar">
        <span className="lp-app-dots">
          <span />
          <span />
          <span />
        </span>
        <span className="lp-app-url">threadly.co.ke/inbox</span>
      </div>
      <div className="lp-app-body">
        <aside className="lp-app-side">
          <div className="lp-app-compose">
            <PenLine size={13} /> New message
          </div>
          <div className="lp-app-folder is-active">
            <Inbox size={14} /> Inbox <span className="lp-app-count">2</span>
          </div>
          <div className="lp-app-folder">
            <Star size={14} /> Starred
          </div>
          <div className="lp-app-folder">
            <Send size={14} /> Sent
          </div>
          <div className="lp-app-folder">
            <FileText size={14} /> Drafts
          </div>
          <div className="lp-app-folder">
            <Archive size={14} /> Archive
          </div>
          <div className="lp-app-account">sales@yourbusiness.co.ke</div>
        </aside>
        <div className="lp-app-list">
          <div className="lp-app-search">
            <Search size={13} /> Search mail
          </div>
          {threads.map((t) => (
            <div key={t.subject} className={`lp-app-thread${t.active ? " is-active" : ""}`}>
              <span className="lp-app-avatar">{t.initials}</span>
              <div className="lp-app-thread-text">
                <div className="lp-app-thread-top">
                  <span className={t.unread ? "lp-app-strong" : undefined}>{t.from}</span>
                  <span className="lp-app-time">{t.time}</span>
                </div>
                <div className={t.unread ? "lp-app-strong" : undefined}>{t.subject}</div>
                <div className="lp-app-snippet">{t.snippet}</div>
              </div>
            </div>
          ))}
        </div>
        <div className="lp-app-read">
          <div className="lp-app-subject">Quote for 40 units</div>
          <div className="lp-app-meta">
            <span className="lp-app-avatar">WK</span>
            <div>
              <div className="lp-app-strong">Wanjiru Kamau</div>
              <div className="lp-app-snippet">to sales@yourbusiness.co.ke</div>
            </div>
            <span className="lp-app-time">9:41</span>
          </div>
          <p className="lp-app-message">
            Hi, thanks for the quick turnaround on the samples. Could you send a quote for 40 units, delivered to our
            Westlands office before the end of the month?
          </p>
          <div className="lp-app-attach">
            <Paperclip size={12} /> quote-request.pdf
          </div>
          <div className="lp-app-reply">
            <div className="lp-app-reply-title">
              <Reply size={12} /> Reply
            </div>
            <div className="lp-app-reply-row">
              <span>To</span> wanjiru@example.com
            </div>
            <div className="lp-app-reply-body">Write your reply…</div>
          </div>
        </div>
      </div>
    </div>
  );
}

export function LandingPage() {
  const year = new Date().getFullYear();
  const { hash } = useLocation();

  // Links like /#pricing (from the sign-in page) arrive before the page has
  // rendered, so the browser can't scroll to the section by itself.
  useEffect(() => {
    if (hash) document.getElementById(hash.slice(1))?.scrollIntoView();
  }, [hash]);

  return (
    <div className="landing">
      <header className="lp-nav">
        <div className="lp-container lp-nav-inner">
          <Link to="/" aria-label="Threadly home">
            <Logo compact />
          </Link>
          <nav className="lp-nav-links" aria-label="Sections">
            <a href="#included">What you get</a>
            <a href="#compare">Compare</a>
            <a href="#pricing">Pricing</a>
            <a href="#faq">Questions</a>
          </nav>
          <div className="lp-nav-actions">
            <Link to="/login" className="lp-btn lp-btn-text">
              Sign in
            </Link>
            <a href={getStartedHref} className="lp-btn lp-btn-primary lp-hide-sm">
              Get started
            </a>
          </div>
        </div>
      </header>

      <main>
        <section className="lp-hero">
          <div className="lp-container">
            <h1 className="lp-h1">Official email for your business, set up for you.</h1>
            <p className="lp-lead">
              Get addresses like sales@yourbusiness.co.ke and an inbox that works on any phone. We connect your domain
              and set up the records that keep your mail out of spam. KES {price} per mailbox a month, with setup
              included.
            </p>
            <div className="lp-cta-row">
              <a href={getStartedHref} className="lp-btn lp-btn-primary lp-btn-lg">
                {getStartedLabel}
              </a>
              <Link to="/login" className="lp-btn lp-btn-outline lp-btn-lg">
                Sign in to your inbox
              </Link>
            </div>
            <p className="lp-hero-note">Keep your domain and your website. Billed in shillings, no dollar card needed.</p>
          </div>
          <div className="lp-container lp-hero-art">
            <InboxIllustration />
          </div>
        </section>

        <section className="lp-section" aria-labelledby="why">
          <div className="lp-container">
            <h2 id="why" className="lp-h2">
              Why use a business email address
            </h2>
            <div className="lp-reasons">
              {REASONS.map((r) => (
                <div key={r.title}>
                  <h3>{r.title}</h3>
                  <p>{r.text}</p>
                </div>
              ))}
            </div>
          </div>
        </section>

        <section id="included" className="lp-section">
          <div className="lp-container">
            <h2 className="lp-h2">What every mailbox includes</h2>
            <dl className="lp-list">
              {INCLUDED.map((item) => (
                <div key={item.title} className="lp-list-item">
                  <dt>
                    <item.icon size={16} aria-hidden="true" />
                    {item.title}
                  </dt>
                  <dd>{item.text}</dd>
                </div>
              ))}
            </dl>
          </div>
        </section>

        <section id="setup" className="lp-section">
          <div className="lp-container">
            <h2 className="lp-h2">Business email setup, done for you</h2>
            <p className="lp-sub">
              Email on your own domain needs MX, SPF, DKIM and DMARC records. Get one wrong and your messages land in
              spam or never arrive. We add every record, check that it verifies, and only then create your mailboxes.
            </p>
            <div className="lp-setup">
              <ol className="lp-steps">
                {SETUP_STEPS.map((s) => (
                  <li key={s.title}>
                    <h3>{s.title}</h3>
                    <p>{s.text}</p>
                  </li>
                ))}
              </ol>
              <figure className="lp-records">
                <figcaption>Example records for yourbusiness.co.ke</figcaption>
                <div className="lp-records-scroll">
                  <table>
                    <thead>
                      <tr>
                        <th scope="col">Type</th>
                        <th scope="col">Name</th>
                        <th scope="col">Value</th>
                        <th scope="col">Status</th>
                      </tr>
                    </thead>
                    <tbody>
                      {DNS_RECORDS.map((r) => (
                        <tr key={r.name}>
                          <td className="lp-records-type">{r.type}</td>
                          <td>{r.name}</td>
                          <td className="lp-records-value">{r.value}</td>
                          <td className="lp-records-ok">Verified</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </figure>
            </div>
          </div>
        </section>

        <section id="compare" className="lp-section">
          <div className="lp-container">
            <h2 className="lp-h2">How Threadly compares</h2>
            <p className="lp-sub">
              Google and Microsoft make excellent email, and hosting packages are cheap. The difference is who does the
              setup, and how you pay.
            </p>
            <div className="lp-compare-scroll">
              <table className="lp-compare">
                <thead>
                  <tr>
                    <td />
                    {COMPARE.columns.map((c, i) => (
                      <th key={c} scope="col" className={i === 0 ? "is-us" : undefined}>
                        {c}
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {COMPARE.rows.map((row) => (
                    <tr key={row.label}>
                      <th scope="row">{row.label}</th>
                      {row.cells.map((cell, i) => (
                        <td key={i} className={i === 0 ? "is-us" : undefined} data-label={COMPARE.columns[i]}>
                          {cell}
                        </td>
                      ))}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        </section>

        <section id="pricing" className="lp-section">
          <div className="lp-container lp-pricing">
            <div>
              <h2 className="lp-h2">
                KES {price} per mailbox, per month{PRICE_NOTE && <span className="lp-price-note">{PRICE_NOTE}</span>}
              </h2>
              <p className="lp-sub">
                One price for every mailbox, with setup included. Add a mailbox when someone joins your team.
              </p>
              <div className="lp-cta-row">
                <a href={getStartedHref} className="lp-btn lp-btn-primary lp-btn-lg">
                  {getStartedLabel}
                </a>
              </div>
            </div>
            <ul className="lp-ticks" aria-label="Included in every mailbox">
              <li>Your own address on your domain</li>
              <li>Domain and DNS setup done for you</li>
              <li>Scam warnings on incoming mail</li>
              <li>Threaded inbox, search and folders</li>
              <li>Works in any browser and on your phone</li>
            </ul>
          </div>
        </section>

        <section id="faq" className="lp-section">
          <div className="lp-container lp-faq-wrap">
            <h2 className="lp-h2">Questions</h2>
            <div className="lp-faq">
              {FAQS.map((f) => (
                <details key={f.q}>
                  <summary>{f.q}</summary>
                  <p>{f.a}</p>
                </details>
              ))}
            </div>
          </div>
        </section>

        <section className="lp-section lp-final">
          <div className="lp-container">
            <h2 className="lp-h2">Ready for an address on your own domain?</h2>
            <p className="lp-sub">Send us your domain and we'll take it from there.</p>
            <div className="lp-cta-row">
              <a href={getStartedHref} className="lp-btn lp-btn-primary lp-btn-lg">
                {getStartedLabel}
              </a>
            </div>
          </div>
        </section>
      </main>

      <footer className="lp-footer">
        <div className="lp-container lp-footer-inner">
          <Logo compact />
          <div className="lp-footer-links">
            <a href={`mailto:${CONTACT_EMAIL}`}>{CONTACT_EMAIL}</a>
            <Link to="/login">Sign in</Link>
          </div>
          <ThemeToggle />
          <span className="lp-footer-copy">© {year} Threadly</span>
        </div>
      </footer>
    </div>
  );
}

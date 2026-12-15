import { Link } from "react-router-dom";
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
  Smartphone,
  Star,
  Zap,
} from "lucide-react";
import { Logo } from "../components/Logo";
import { ThemeToggle } from "../components/ThemeToggle";
import "./landing.css";

// Where "Get started" and the footer point. Confirm this address exists
// before shipping; it is the only way a prospect can reach us from here.
const CONTACT_EMAIL = "hello@threadly.co.ke";
// Matches the schema default for mailboxes.monthly_fee_kes.
const PRICE_KES = 500;

const contactHref = `mailto:${CONTACT_EMAIL}?subject=${encodeURIComponent("Business email with Threadly")}`;

const INCLUDED = [
  {
    icon: AtSign,
    title: "An address on your domain",
    text: "Send and receive as you@yourbusiness.co.ke, so customers see your business name instead of a free webmail address.",
  },
  {
    icon: MessagesSquare,
    title: "Replies kept together",
    text: "Each reply is grouped with the message it answers, so a whole back-and-forth reads top to bottom on one screen.",
  },
  {
    icon: Zap,
    title: "New mail without refreshing",
    text: "Messages appear in the open inbox as they arrive. There is no sync button and nothing to wait for.",
  },
  {
    icon: Search,
    title: "Search and folders",
    text: "Search every conversation, star what matters, and move the rest to archive, spam or trash.",
  },
  {
    icon: PenLine,
    title: "Drafts, signatures and attachments",
    text: "Save a message and finish it later, set a signature once, and attach files to anything you send.",
  },
  {
    icon: Smartphone,
    title: "Works on your phone",
    text: "Open Threadly in your phone's browser, or add it to the home screen on iPhone or Android so it opens full screen.",
  },
];

const SETUP_STEPS = [
  {
    title: "Tell us your domain",
    text: "Send us the domain you already own. If you don't have one yet, we'll tell you where to register it.",
  },
  {
    title: "We add and verify the records",
    text: "We put the mail records on your domain and wait for them to verify before anyone sends a message.",
  },
  {
    title: "Your team signs in",
    text: "Each person gets their own login and mailbox. They open Threadly in a browser and start writing.",
  },
];

const DNS_RECORDS = [
  { type: "MX", name: "@", value: "inbound mail server" },
  { type: "TXT", name: "send", value: "v=spf1 include:… ~all" },
  { type: "TXT", name: "mail._domainkey", value: "p=MIGfMA0GCSqGSIb3…" },
  { type: "TXT", name: "_dmarc", value: "v=DMARC1; p=none;" },
];

const FAQS = [
  {
    q: "Do I need to be technical?",
    a: "No. We add the DNS records and verify the domain. All you do is sign in.",
  },
  {
    q: "Can I keep the domain I already have?",
    a: "Yes. Threadly works with the domain you already own, whether it ends in .co.ke, .com or something else.",
  },
  {
    q: "Will my website keep working?",
    a: "Yes. Email records sit next to your website's records. Your site stays where it is.",
  },
  {
    q: "How many mailboxes can I have?",
    a: `As many as your team needs. Each one has its own login and costs KES ${PRICE_KES} a month.`,
  },
  {
    q: "Can other businesses on Threadly see my mail?",
    a: "No. Every mailbox is tied to its own login, and the database only returns mail to the mailbox it belongs to.",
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
  return (
    <div className="landing">
      <header className="lp-nav">
        <div className="lp-container lp-nav-inner">
          <Link to="/" aria-label="Threadly home">
            <Logo compact />
          </Link>
          <nav className="lp-nav-links" aria-label="Sections">
            <a href="#included">What's included</a>
            <a href="#setup">Setup</a>
            <a href="#pricing">Pricing</a>
            <a href="#faq">FAQ</a>
          </nav>
          <div className="lp-nav-actions">
            <Link to="/login" className="lp-btn lp-btn-text">
              Sign in
            </Link>
            <a href={contactHref} className="lp-btn lp-btn-primary lp-hide-sm">
              Get started
            </a>
          </div>
        </div>
      </header>

      <main>
        <section className="lp-hero">
          <div className="lp-container">
            <h1 className="lp-h1">Business email on your own domain, set up for you.</h1>
            <p className="lp-lead">
              Threadly gives each person on your team an address like you@yourbusiness.co.ke and a clean inbox that
              works in any browser and on your phone. We configure the domain. You start sending. KES {PRICE_KES} per
              mailbox a month.
            </p>
            <div className="lp-cta-row">
              <a href={contactHref} className="lp-btn lp-btn-primary lp-btn-lg">
                Get started
              </a>
              <Link to="/login" className="lp-btn lp-btn-outline lp-btn-lg">
                Sign in to your inbox
              </Link>
            </div>
          </div>
          <div className="lp-container lp-hero-art">
            <InboxIllustration />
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
            <h2 className="lp-h2">We set up your domain's DNS for you</h2>
            <p className="lp-sub">
              Email on your own domain needs MX, SPF, DKIM and DMARC records. Get them wrong and your messages land in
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

        <section id="pricing" className="lp-section">
          <div className="lp-container lp-pricing">
            <div>
              <h2 className="lp-h2">KES {PRICE_KES} per mailbox, per month</h2>
              <p className="lp-sub">
                One price for every mailbox, billed monthly. Add a mailbox when someone joins your team.
              </p>
              <div className="lp-cta-row">
                <a href={contactHref} className="lp-btn lp-btn-primary lp-btn-lg">
                  Get started
                </a>
              </div>
            </div>
            <ul className="lp-ticks" aria-label="Included in every mailbox">
              <li>Your own address on your domain</li>
              <li>Domain and DNS setup done for you</li>
              <li>Threaded inbox, search and folders</li>
              <li>Drafts, signatures and attachments</li>
              <li>Use it in any browser or on your phone</li>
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

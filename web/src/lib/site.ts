// Public business details used by the landing page, the sign-in page and
// the SEO tags in index.html. Keep them here so there is one place to
// update. Anything marked CONFIRM is a placeholder until checked.

export const SITE_URL = "https://threadly.co.ke";

// CONFIRM: the inbox that receives sales enquiries.
export const CONTACT_EMAIL = "growth@threadly.co.ke";

// CONFIRM: WhatsApp number in international format without "+" or spaces,
// for example "254712345678". While empty, "Get started" opens an email
// instead. Research for this page found Kenyan buyers expect WhatsApp, so
// fill this in before running any traffic to the site.
export const WHATSAPP_NUMBER = "254114399034";

// Matches the schema default for mailboxes.monthly_fee_kes.
export const PRICE_KES = 500;

// CONFIRM: say whether the price includes 16% VAT, e.g. "VAT included" or
// "plus VAT". Kenyan consumer guidelines expect the full price to be clear.
// Left empty, nothing is shown.
export const PRICE_NOTE = "VAT included";

const enquiry = "Hi Threadly, I'd like business email for my domain:";

export const getStartedHref = WHATSAPP_NUMBER
  ? `https://wa.me/${WHATSAPP_NUMBER}?text=${encodeURIComponent(enquiry + " ")}`
  : `mailto:${CONTACT_EMAIL}?subject=${encodeURIComponent("Business email with Threadly")}&body=${encodeURIComponent(enquiry + " ")}`;

export const getStartedLabel = WHATSAPP_NUMBER ? "Chat with us on WhatsApp" : "Get started";

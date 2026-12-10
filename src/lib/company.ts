/**
 * The company this assistant works for. Change these values to rebrand the demo.
 */
export const COMPANY = {
  name: "Northwind Hosting",
  supportEmail: "support@northwind-hosting.example",
};

/** Shown before the conversation starts. */
export const CHAT_GREETING = `Hi! I can answer questions about ${COMPANY.name}'s plans, billing, refunds and setup.`;

/** Example questions shown before the conversation starts. */
export const CHAT_SUGGESTIONS = [
  "Can I get a refund after 20 days?",
  "How much does the Business plan cost?",
  "Do you offer phone support?",
];

/** What the assistant can help with, used when redirecting the customer. */
const TOPICS = "plans and pricing, billing and refunds, domains, email, backups, and setting up your website";

/** The exact reply used when the documents don't contain the answer. */
export const FALLBACK_ANSWER =
  `I couldn't find the answer to that in ${COMPANY.name}'s documentation. ` +
  `Please contact our support team at ${COMPANY.supportEmail} and they'll be happy to help.`;

/**
 * Fixed replies for messages that aren't questions about the company.
 * Fixed text means these can never contain invented facts.
 */
export const CANNED_REPLIES = {
  greeting: `Hi! I'm ${COMPANY.name}'s support assistant. I can help with ${TOPICS}. What would you like to know?`,
  thanks: "You're welcome! Is there anything else I can help you with?",
  // Ends the conversation: no question, so "bye" or "no" doesn't start a loop.
  goodbye: `Thanks for contacting ${COMPANY.name}. Have a great day!`,
  frustration:
    `I'm sorry you're having a frustrating experience, and I'd like to help. ` +
    `Could you tell me what's going wrong? You can also reach our support team at ${COMPANY.supportEmail}.`,
  competitor:
    `I can't compare ${COMPANY.name} with other companies, but I'm happy to tell you about our plans, ` +
    `features and policies so you can decide what's right for you. What would you like to know?`,
  off_topic: `I can only help with questions about ${COMPANY.name}: ${TOPICS}. What would you like to know?`,
  nonsense: `Sorry, I didn't understand that. I can help with ${TOPICS}. What would you like to know?`,
} as const;

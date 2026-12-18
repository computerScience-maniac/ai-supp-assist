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

/** Example questions on the landing page. */
export const LANDING_EXAMPLE_QUESTIONS = [
  "Can I get a refund after 20 days?",
  "Is a domain included with the Business plan?",
  "How do I connect a domain I bought somewhere else?",
  "Can I run a Python app?",
];

export const PLAN_NAMES = ["Starter", "Business", "Pro"] as const;

/** The question asked by a plan's "Ask about ..." button. */
export function planQuestion(plan: string): string {
  return `What's included in the ${plan} plan?`;
}

/**
 * Questions offered as buttons. Their answers are stored after the first time
 * (see lib/answer-cache.ts), so they are instant, cost no AI quota, and still
 * work when the daily quota is used up.
 */
export const CACHED_QUESTIONS = [
  ...CHAT_SUGGESTIONS,
  ...LANDING_EXAMPLE_QUESTIONS,
  ...PLAN_NAMES.map(planQuestion),
];

/** What the assistant can help with, used when redirecting the customer. */
const TOPICS = "plans and pricing, billing and refunds, domains, email, backups, and setting up your website";

/** The exact reply used when the documents don't contain the answer. */
export const FALLBACK_ANSWER =
  `I couldn't find the answer to that in ${COMPANY.name}'s documentation. ` +
  `Please contact our support team at ${COMPANY.supportEmail} and they'll be happy to help.`;

/**
 * Sent instead of an answer that, even when written again, used numbers found
 * in none of its sources (lib/number-check.ts): no answer beats a wrong price.
 */
export const SUPPORT_FALLBACK =
  `I'm sorry, I couldn't put together a reliable answer to that from ${COMPANY.name}'s documentation. ` +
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
  assistant:
    `Yes, I'm here! I'm ${COMPANY.name}'s AI assistant, and I answer from our documentation. ` +
    `If you'd rather talk to a person, our support team is at ${COMPANY.supportEmail}. What would you like to know?`,
  // The customer says they have another question, without asking it yet.
  more: "Of course! What would you like to know?",
  // Used when the planner's own clarifying question is missing or unusable.
  vague: "Could you tell me a bit more about what you need? For example, are you asking about prices, billing or a refund?",
  // Used instead of a second clarifying question in a row, so the chat never loops.
  vagueAgain:
    "No problem! Just type your question in your own words. For example:\n\n" +
    CHAT_SUGGESTIONS.map((q) => `- ${q}`).join("\n"),
} as const;

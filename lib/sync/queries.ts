import { isFreeMailDomain } from "./free-mail";

export type JobQueries = {
  sent: string[];
  reply: string[];
  bounce: string[];
};

function domainOf(email: string): string {
  return email.slice(email.indexOf("@") + 1);
}

/** Builds the Gmail search queries for one job's contact emails (§3.1–3.3). */
export function buildJobQueries(contactEmails: string[], lookbackDays: number): JobQueries {
  const sent: string[] = [];
  const reply: string[] = [];
  const bounce: string[] = [];
  const domainsQueried = new Set<string>();

  for (const email of contactEmails) {
    sent.push(`in:sent to:${email} newer_than:${lookbackDays}d`);
    bounce.push(`from:(mailer-daemon OR postmaster) newer_than:${lookbackDays}d "${email}"`);
    reply.push(`from:${email} newer_than:${lookbackDays}d`);

    const domain = domainOf(email);
    if (domain && !isFreeMailDomain(domain) && !domainsQueried.has(domain)) {
      domainsQueried.add(domain);
      reply.push(`from:*@${domain} newer_than:${lookbackDays}d`);
    }
  }

  return { sent, reply, bounce };
}

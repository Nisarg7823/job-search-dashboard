const MY_NAME = "Nisarg Patel";

export function followUpTemplate({
  role,
  company,
  link,
}: {
  role: string;
  company: string;
  link: string | null;
}): string {
  const lines = [
    `Hi,`,
    ``,
    `Just following up on my application for the ${role} role at ${company} — wanted to check if there's any update.`,
    ...(link ? [``, link] : []),
    ``,
    `Thanks,`,
    MY_NAME,
  ];
  return lines.join("\n");
}

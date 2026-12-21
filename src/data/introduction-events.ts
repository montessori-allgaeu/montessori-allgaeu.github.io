import { today } from "./calendar";

interface IntroductionEvent {
  title: string;
  date: string;
  category: string;
  audience?: string;
  registrationDeadline?: string;
}

export const eventAudiences = [
  "Alle",
  "Familien",
  "Pädagogik & Ausbildung",
  "Monte-Gemeinschaft",
] as const;

export function isFamilyIntroductionEvent(event: Pick<IntroductionEvent, "category" | "audience">) {
  return (
    (event.category === "Kennenlernen" || event.category === "Informationsabend") &&
    (!event.audience || event.audience === "Alle" || event.audience === "Familien")
  );
}

export function getNextIntroductionEvent<T extends IntroductionEvent>(
  events: readonly T[],
  now = new Date(),
): T | undefined {
  const day = today(now);

  return events
    .filter(
      (event) =>
        isFamilyIntroductionEvent(event) &&
        event.date >= day &&
        (!event.registrationDeadline || event.registrationDeadline >= day),
    )
    .sort((a, b) => a.date.localeCompare(b.date) || a.title.localeCompare(b.title, "de"))[0];
}

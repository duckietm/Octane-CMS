/** Shared by the Prime application pages (Vacancies, Applications, Apply). */

/** Where a position's application form is. */
export const applyLink = (position: {
  kind: "rank" | "team";
  id: number;
}): string =>
  `/community/${position.kind === "team" ? "team" : "staff"}-applications/${position.id}`;

/** The English text (for t()) of a position kind. */
export const kindLabel = (kind: "rank" | "team"): string =>
  kind === "team" ? "Community team" : "Staff rank";

/** The English text (for t()) of an application status (pending, approved, rejected). */
export const statusLabel = (status: string | null): string =>
  status === "approved"
    ? "Accepted"
    : status === "rejected"
      ? "Rejected"
      : "In review";

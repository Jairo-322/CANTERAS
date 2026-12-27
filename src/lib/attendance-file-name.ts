export function attendanceCategoryFileName(categoryName: string | null | undefined): string {
  const normalized = (categoryName ?? "")
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/[^a-zA-Z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "");

  return normalized || "general";
}

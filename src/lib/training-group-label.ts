export function trainingGroupLabel(name: string): string {
  const label = name
    .replace(
      /\s*(?:[-–—·]\s*)?Temporada\s+\d{4}(?:\s*[-–—]\s*\d{2,4})?\s*$/i,
      "",
    )
    .trim();
  return label || "Grupo de entrenamiento";
}
